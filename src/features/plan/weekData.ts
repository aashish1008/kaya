import type { KayaDB } from '../../db/db';
import { plannedVolume } from '../../domain/prescription';
import {
  getSessionMinutes,
  loadDayPlan,
  overridesBetween,
  type DayPlan,
  type SessionMinutes,
} from '../../db/repos/plan';
import { fitWeek, type FitDay } from '../../domain/sessionFit';
import { currentSchedule, getProfile } from '../../db/repos/profile';
import type { Exercise, Profile, Schedule } from '../../db/schema';
import { addDays, compareLocalDate, type LocalDate } from '../../domain/localDate';
import { weeklyVolume, type Muscle } from '../../domain/volume';
import type { WeekPattern } from '../../lib/calendar';
import { currentWeekIndex, planWeek, type PlanWeek } from '../../lib/weekPlan';

export type WeekData = {
  profile: Profile;
  schedule: Schedule;
  pattern: WeekPattern;
  week: PlanWeek;
  plans: Map<string, DayPlan>;
  /** Workout length the suggested days are fitted to (ALGORITHMS §17). */
  budgetMin: SessionMinutes;
};

/** One program week with statuses and each day's exercises (after "always use" swaps). */
export async function loadWeek(
  db: KayaDB,
  index: number | null,
  today: LocalDate,
): Promise<WeekData | null> {
  const [profile, schedule] = await Promise.all([getProfile(db), currentSchedule(db)]);
  if (!profile || !schedule) return null;
  const pattern = schedule.week_pattern as WeekPattern;
  const idx = index ?? currentWeekIndex(schedule.start_date, today);
  const from = addDays(schedule.start_date, (idx - 1) * 7);
  const to = addDays(from, 6);
  const [sessions, overrides] = await Promise.all([
    db.workout_session.where('date').between(from, to, true, true).toArray(),
    overridesBetween(db, from, to),
  ]);
  const week = planWeek({
    pattern,
    programStart: schedule.start_date,
    index: idx,
    today,
    sessions,
    overrides,
  });
  const dayIds = [...new Set(week.days.map((d) => d.dayId).filter((x): x is string => x != null))];
  const plans = new Map<string, DayPlan>();
  for (const id of dayIds) {
    const p = await loadDayPlan(db, id);
    if (p) plans.set(id, p);
  }
  const budgetMin = await getSessionMinutes(db);
  // The program's own level (after moving up, this week keeps the old level until Monday).
  const program = await db.program.get(schedule.program_id);
  const level = (program?.level as Profile['level'] | undefined) ?? profile.level;
  return {
    profile,
    schedule,
    pattern,
    week,
    plans: fitPlans(week, plans, budgetMin, level),
    budgetMin,
  };
}

/** §17: suggested days get the set counts fitted to the workout length; custom days as they are. */
function fitPlans(
  week: PlanWeek,
  plans: Map<string, DayPlan>,
  budgetMin: SessionMinutes,
  level: Profile['level'],
): Map<string, DayPlan> {
  const days: FitDay[] = [...plans].map(([dayId, p]) => ({
    dayId,
    times: Math.max(1, week.days.filter((d) => d.dayId === dayId).length),
    fixed: p.custom,
    trimOnly: p.day.cardio != null || /light/i.test(p.day.name),
    items: p.items.map((it) => ({
      key: it.pe.id,
      sets: it.pe.sets,
      rest_sec: it.pe.rest_sec,
      mechanic: it.exercise.mechanic,
      muscles: musclesOf(it.exercise),
    })),
  }));
  // §17: no growing in beginner weeks 1–4 (RIR 3–4 learning weeks) or for a 45 min budget.
  const grow = budgetMin >= 60 && !(level === 'beginner' && week.index <= 4);
  const fit = fitWeek(days, budgetMin, level, { grow });
  return new Map(
    [...plans].map(([dayId, p]) => {
      const sets = fit.get(dayId);
      if (!sets) return [dayId, p];
      return [
        dayId,
        {
          ...p,
          items: p.items.map((it) => ({
            ...it,
            pe: { ...it.pe, sets: sets.get(it.pe.id) ?? it.pe.sets },
          })),
        },
      ];
    }),
  );
}

/** The day's plan as fitted for the week that `date` falls in (falls back to the plain day). */
export async function fittedDayPlan(
  db: KayaDB,
  programDayId: string,
  date: LocalDate,
): Promise<DayPlan | null> {
  const schedule = await currentSchedule(db);
  if (schedule) {
    const week = await loadWeek(db, currentWeekIndex(schedule.start_date, date), date);
    const p = week?.plans.get(programDayId);
    if (p) return p;
  }
  return loadDayPlan(db, programDayId);
}

/** The next planned session after `after` (skips rest, skipped and moved-away days). */
export async function nextSession(
  db: KayaDB,
  after: LocalDate,
  today: LocalDate,
): Promise<{ date: LocalDate; plan: DayPlan } | null> {
  const schedule = await currentSchedule(db);
  if (!schedule) return null;
  const start = currentWeekIndex(schedule.start_date, after);
  for (let idx = start; idx <= start + 1; idx++) {
    const data = await loadWeek(db, idx, today);
    if (!data) return null;
    for (const day of data.week.days) {
      if (compareLocalDate(day.date, after) <= 0 || !day.dayId) continue;
      if (day.status === 'skipped' || day.status === 'moved' || day.status === 'done') continue;
      const plan = data.plans.get(day.dayId);
      if (plan) return { date: day.date, plan };
    }
  }
  return null;
}

export type MuscleProgress = { muscle: Muscle; done: number; planned: number };

/** "This week so far": fractional sets done vs planned, per muscle (§11 counting). */
export async function weekVolume(db: KayaDB, data: WeekData): Promise<MuscleProgress[]> {
  const exercises = new Map((await db.exercise.toArray()).map((e) => [e.id, e]));
  const muscles = new Map(
    [...exercises.values()].map((e: Exercise) => [
      e.id,
      { primary: e.primary_muscle as Muscle, secondary: e.secondary_muscles as Muscle[] },
    ]),
  );
  // Planned: every session in the week, as if all sets were done.
  const plannedSets = data.week.days.flatMap((d) => {
    const plan = d.dayId ? data.plans.get(d.dayId) : undefined;
    return (plan?.items ?? []).flatMap((it) =>
      Array.from({ length: it.pe.sets }, () => ({
        exerciseId: it.exercise.id,
        isWarmup: false,
        completed: true,
      })),
    );
  });
  const sessions = await db.workout_session
    .where('date')
    .between(data.week.from, data.week.to, true, true)
    .toArray();
  const done = (
    await db.set_log
      .where('session_id')
      .anyOf(sessions.map((s) => s.id))
      .toArray()
  )
    .filter((s) => s.deleted_at == null)
    .map((s) => ({
      exerciseId: s.exercise_id,
      isWarmup: s.is_warmup === 1,
      completed: s.completed === 1,
    }));
  const plan = weeklyVolume(plannedSets, muscles);
  const got = weeklyVolume(done, muscles);
  return (Object.keys(plan) as Muscle[])
    .map((m) => ({ muscle: m, done: got[m] ?? 0, planned: plan[m] ?? 0 }))
    .filter((m) => m.planned >= 1)
    .sort((a, b) => b.planned - a.planned);
}

/** §11 planned fractional sets per muscle for the calendar week (each scheduled day counted). */
export function plannedWeekVolume(data: WeekData): Partial<Record<Muscle, number>> {
  const times = new Map<string, number>();
  for (const d of data.week.days) if (d.dayId) times.set(d.dayId, (times.get(d.dayId) ?? 0) + 1);
  return plannedVolume(
    [...times].flatMap(([dayId, n]) =>
      (data.plans.get(dayId)?.items ?? []).map((it) => ({
        sets: it.pe.sets,
        times: n,
        muscles: musclesOf(it.exercise),
      })),
    ),
  );
}

/** How many times a program day occurs in the week. */
export function timesInWeek(data: WeekData, dayId: string): number {
  return data.week.days.filter((d) => d.dayId === dayId).length;
}

export const musclesOf = (e: Exercise) => ({
  primary: e.primary_muscle as Muscle,
  secondary: e.secondary_muscles as Muscle[],
});

import { bestE1rmByDate, topLifts } from '../../domain/body';
import type { HealthEvent } from '../../domain/checkin';
import { bmrMifflinMale } from '../../domain/energy';
import { levelUpGate, attendance, type LevelGate } from '../../domain/levels';
import {
  addDays,
  ageOn,
  daysBetween,
  startOfWeekMonday,
  type LocalDate,
} from '../../domain/localDate';
import { weeklyStreak, type Streak } from '../../domain/streaks';
import { buildCheckin, type CheckinSummary } from '../../domain/weekly';
import {
  checkinReview,
  dueCheckin,
  tdeeWindow,
  weekIndex,
  type WeekPattern,
} from '../../lib/calendar';
import { nowMs, today as clockToday } from '../../lib/clock';
import { toDomainState } from '../../lib/training';
import { planWeek } from '../../lib/weekPlan';
import { newId, type KayaDB } from '../db';
import type { SupplementEvent, Targets } from '../schema';
import { measurements, supplementEvents, weights } from './body';
import { foodLogBetween } from './food';
import { deleteMeta, getMeta } from './meta';
import { overridesBetween } from './plan';
import { checkinHistory, firstSchedule, getProfile, scheduleOn, targetsOn } from './profile';
import { liftHistory } from './training';

/** One finished program week for the streak and attendance (§14, §15). */
export type WeekRecord = { from: LocalDate; planned: number; done: number; daysLogged: number };

/**
 * Every finished week since the program started (the current week is never included). Each
 * week uses the schedule in force on its Monday, so a level-up mid-history is counted right.
 * Planned = days with a session (a moved session counts once, on its new day); done = finished.
 */
export async function weekHistory(db: KayaDB, today: LocalDate): Promise<WeekRecord[]> {
  const first = await firstSchedule(db);
  if (!first) return [];
  const out: WeekRecord[] = [];
  const thisWeek = startOfWeekMonday(today);
  for (let from = first.start_date; from < thisWeek; from = addDays(from, 7)) {
    const to = addDays(from, 6);
    const schedule = await scheduleOn(db, from);
    if (!schedule) continue;
    const [sessions, overrides, food, programDays] = await Promise.all([
      db.workout_session.where('date').between(from, to, true, true).toArray(),
      overridesBetween(db, from, to),
      foodLogBetween(db, from, to),
      db.program_day.where('program_id').equals(schedule.program_id).toArray(),
    ]);
    const optional = new Set(programDays.filter((x) => x.optional === 1).map((x) => x.id));
    const week = planWeek({
      pattern: schedule.week_pattern as WeekPattern,
      programStart: schedule.start_date,
      index: weekIndex(schedule.start_date, from),
      today,
      sessions,
      overrides,
    });
    const sessionDays = week.days.filter((d) => d.dayId != null && d.status !== 'moved');
    // An optional day is never planned; doing it still counts as done (attendance caps at 1).
    out.push({
      from,
      planned: sessionDays.filter((d) => !optional.has(d.dayId as string)).length,
      done: sessionDays.filter((d) => d.status === 'done').length,
      daysLogged: new Set(food.filter((f) => f.kcal > 0).map((f) => f.date)).size,
    });
  }
  return out;
}

export async function currentStreak(db: KayaDB, today: LocalDate): Promise<Streak> {
  return weeklyStreak(await weekHistory(db, today));
}

/**
 * `weekly_checkin.week_start` is the first of the 7 days a check-in closes (check-in date − 6),
 * so the check-in date is week_start + 6 whatever the check-in weekday.
 */
const checkinDateOf = (weekStart: LocalDate) => addDays(weekStart, 6);

export async function dueCheckinOn(db: KayaDB, today: LocalDate): Promise<LocalDate | null> {
  const [profile, first, history] = await Promise.all([
    getProfile(db),
    firstSchedule(db),
    checkinHistory(db),
  ]);
  if (!profile || !first) return null;
  const last = history[0];
  // Check-ins start once there are targets (the setup day): with a start date in the past, a
  // check-in day before setup is not "missed" — there is nothing to check (v1.2.0).
  const setupDay = (await db.targets.orderBy('effective_from').first())?.effective_from ?? null;
  let done = last ? checkinDateOf(last.week_start) : null;
  for (let i = 0; i < 60; i++) {
    const due = dueCheckin(first.start_date, today, profile.checkin_weekday, done);
    if (!due || !setupDay || due >= setupDay) return due;
    done = due;
  }
  return null;
}

/** Everything a check-in on `checkinDate` needs, read from the logs, then built (§5–7). */
export async function loadCheckin(
  db: KayaDB,
  checkinDate: LocalDate,
): Promise<CheckinSummary | null> {
  const [profile, first, targets, w, m, lifts, exercises, events] = await Promise.all([
    getProfile(db),
    firstSchedule(db),
    targetsOn(db, checkinDate),
    weights(db),
    measurements(db),
    liftHistory(db),
    db.exercise.toArray(),
    supplementEvents(db),
  ]);
  if (!profile || !first || !targets) return null;
  const start = first.start_date;
  const food = await foodLogBetween(db, start, addDays(checkinDate, -1));
  const kcalByDay = new Map<string, number>();
  for (const f of food) kcalByDay.set(f.date, (kcalByDay.get(f.date) ?? 0) + f.kcal);
  const intake = [];
  for (let x = start; x < checkinDate; x = addDays(x, 1)) {
    intake.push({ date: x, kcal: kcalByDay.get(x) ?? null });
  }

  const byId = new Map(exercises.map((e) => [e.id, e]));
  const top = topLifts(
    lifts.map((l) => ({
      exerciseId: l.exerciseId,
      sessions: l.sessions,
      compound: byId.get(l.exerciseId)?.mechanic === 'compound',
      loaded: byId.get(l.exerciseId)?.load === 'external',
    })),
  );
  // No weigh-in yet on or before the check-in: the first one (setup) keeps the BMR floor real.
  const lastWeight =
    w.filter((x) => x.date <= checkinDate).at(-1)?.weight_kg ?? w[0]?.weight_kg ?? 0;
  return buildCheckin({
    checkinDate,
    // The 7 days a check-in closes end the day before it; for a Sunday check-in that is the
    // same program week, for other weekdays the week before.
    reviewWeeks: checkinReview(start, addDays(checkinDate, -1)),
    window: tdeeWindow(start, checkinDate),
    weights: w.map((x) => ({ date: x.date, weightKg: x.weight_kg })),
    intake,
    waists: m
      .filter((x) => x.waist_navel_cm != null)
      .map((x) => ({ date: x.date, cm: x.waist_navel_cm as number })),
    lifts: top.map((id) => bestE1rmByDate(lifts.find((l) => l.exerciseId === id)?.sets ?? [])),
    events: events.map((e) => ({ date: e.date, kind: e.kind })),
    targets: {
      kcal: targets.kcal,
      proteinG: targets.protein_g,
      carbsG: targets.carbs_g,
      fatG: targets.fat_g,
      fibreG: targets.fibre_g,
      steps: targets.steps,
      tdee: targets.tdee_estimate,
    },
    bmr: bmrMifflinMale(lastWeight, profile.height_cm, ageOn(profile.birth_date, checkinDate)),
  });
}

export type CheckinEventKind = Extract<
  HealthEvent['kind'],
  'creatine_start' | 'illness' | 'high_sodium'
>;

/**
 * Save the check-in snapshot, and on Accept the new targets. New targets start the day after
 * the check-in, or today if the check-in was done late, so past days are never re-targeted.
 * Events (creatine, illness, salty food) are dated to the check-in day.
 */
export async function saveCheckinDecision(
  db: KayaDB,
  s: CheckinSummary,
  choice: { accepted: boolean; events: readonly CheckinEventKind[] },
): Promise<void> {
  const c = s.checkinDate;
  const day = clockToday();
  const effective = addDays(c, 1) > day ? addDays(c, 1) : day;
  const trendStart = s.trendWeekAgoKg == null ? null : Math.round(s.trendWeekAgoKg * 100) / 100;
  const weekStart = addDays(c, -6);
  await db.transaction('rw', [db.weekly_checkin, db.targets, db.supplement_event], async () => {
    // One row per check-in: a double tap or a second save replaces the first.
    const existing = await db.weekly_checkin.where('week_start').equals(weekStart).first();
    await db.weekly_checkin.put({
      id: existing?.id ?? newId(),
      week_start: weekStart,
      trend_start: trendStart,
      trend_end: s.trendKg,
      pct_change: s.weekRatePct,
      avg_kcal: s.avgKcal,
      days_logged: s.daysLogged,
      tdee_backcalc: s.tdee.ok ? s.tdee.value.tdeeBack : null,
      tdee_used: s.tdee.ok ? s.tdee.value.tdeeUsed : null,
      waist_change_cm: s.waistChangeCm,
      recommendation: s.recommendation.message,
      accepted: choice.accepted ? 1 : 0,
      created_at: nowMs(),
    });
    if (choice.accepted) {
      const row: Targets = {
        id: newId(),
        effective_from: effective,
        kcal: s.kcal,
        protein_g: s.macros.proteinG,
        carbs_g: s.macros.carbsG,
        fat_g: s.macros.fatG,
        fibre_g: s.macros.fibreG,
        steps: s.steps,
        tdee_estimate: s.maintenance,
        reason: `Check-in ${c}: ${s.recommendation.message}`,
      };
      // One targets row per day: a second accept the same day replaces the first.
      const same = await db.targets.where('effective_from').equals(effective).first();
      await db.targets.put(same ? { ...row, id: same.id } : row);
    }
    for (const kind of choice.events) {
      const e: SupplementEvent = { id: newId(), date: c, kind, note: '' };
      await db.supplement_event.put(e);
    }
  });
}

export type LevelStatus = LevelGate & {
  weeksAtLevel: number;
  attendance6w: number;
  /** Set after moving up, until the new program starts (Monday): no second move meanwhile. */
  pendingFrom: LocalDate | null;
};

/** Compound exercises in the program in force on `date` (the §14 "main lifts"). */
async function mainLiftIds(db: KayaDB, date: LocalDate): Promise<Set<string>> {
  const schedule = await scheduleOn(db, date);
  if (!schedule) return new Set();
  const days = await db.program_day.where('program_id').equals(schedule.program_id).toArray();
  const pes = await db.program_exercise
    .where('program_day_id')
    .anyOf(days.map((x) => x.id))
    .toArray();
  const ids = [...new Set(pes.map((pe) => pe.exercise_id))];
  const exercises = await db.exercise.bulkGet(ids);
  return new Set(exercises.flatMap((e) => (e && e.mechanic === 'compound' ? [e.id] : [])));
}

/** §14 gate from the logs: weeks at level, stalled main lifts, 6-week attendance, form check. */
export async function levelUpStatus(db: KayaDB, today: LocalDate): Promise<LevelStatus> {
  const [profile, history, states, main, formChecked, schedules] = await Promise.all([
    getProfile(db),
    weekHistory(db, today),
    db.exercise_state.toArray(),
    mainLiftIds(db, today),
    getMeta<boolean>(db, 'form_checked'),
    db.schedule.toArray(),
  ]);
  const pendingFrom =
    schedules
      .filter((x) => x.start_date > today)
      .map((x) => x.start_date)
      .sort()[0] ?? null;
  const level = profile?.level ?? 'beginner';
  const started = profile?.level_started_on ?? today;
  const weeksAtLevel = Math.max(0, Math.floor(daysBetween(started, today) / 7));
  const last6 = history.slice(-6);
  const att = attendance(
    last6.reduce((n, w) => n + w.planned, 0),
    last6.reduce((n, w) => n + w.done, 0),
  );
  const gate = levelUpGate({
    level,
    weeksAtLevel,
    mainLiftStates: states.filter((s) => main.has(s.exercise_id)).map(toDomainState),
    attendance6w: att,
    formChecked: formChecked === true,
  });
  return pendingFrom
    ? { ...gate, next: null, eligible: false, weeksAtLevel: 0, attendance6w: att, pendingFrom }
    : { ...gate, weeksAtLevel, attendance6w: att, pendingFrom: null };
}

/**
 * Move up a level (the gate is a heuristic; the user may override it): the next level's
 * program starts next Monday, so the current week stays as planned. The form self-check
 * resets for the new level.
 */
export async function moveUpLevel(db: KayaDB, today: LocalDate): Promise<void> {
  const profile = await getProfile(db);
  if (!profile) return;
  const status = await levelUpStatus(db, today);
  if (!status.next || status.pendingFrom) return;
  const program = await db.program.where('level').equals(status.next).first();
  if (!program?.week_pattern) throw new Error(`No ${status.next} program loaded`);
  const monday = addDays(startOfWeekMonday(today), 7);
  await db.transaction('rw', [db.profile, db.schedule, db.meta], async () => {
    await db.schedule.put({
      id: newId(),
      program_id: program.id,
      start_date: monday,
      week_pattern: program.week_pattern,
    });
    await db.profile.put({
      ...profile,
      level: status.next as NonNullable<typeof status.next>,
      level_started_on: monday,
      updated_at: nowMs(),
    });
    await deleteMeta(db, 'form_checked');
  });
}

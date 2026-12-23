import type { KayaDB } from '../../db/db';
import { getMeta, setMeta } from '../../db/repos/meta';
import { lastSessionSets, loadDayPlan } from '../../db/repos/plan';
import { getProfile, scheduleOn } from '../../db/repos/profile';
import { setsForSession, workSetHistory } from '../../db/repos/training';
import type { Exercise, SetLog, WorkoutSession } from '../../db/schema';
import { planExercise, type PlannedExercise } from '../../lib/training';
import { startSession } from '../../db/repos/training';
import { fittedDayPlan } from '../plan/weekData';
import type { DayPlan } from '../../db/repos/plan';
import { weekIndex } from '../../lib/calendar';
import { targetRir, type RirRange } from '../../domain/progression';

/** Per-workout choices that must survive the app closing: today-only swaps and found starting weights. */
export type SessionState = {
  sessionId: string;
  /** program_exercise id → exercise id used today only. */
  swaps: Record<string, string>;
  /** exercise id → working weight found with "Find your starting weight". */
  weights: Record<string, number>;
  /** program_exercise id → sets fitted when the workout started (§17), kept if the length changes. */
  sets?: Record<string, number>;
};

export async function getSessionState(db: KayaDB, sessionId: string): Promise<SessionState> {
  const s = await getMeta<SessionState>(db, 'session_state');
  return s?.sessionId === sessionId ? s : { sessionId, swaps: {}, weights: {} };
}

export async function updateSessionState(
  db: KayaDB,
  sessionId: string,
  change: (s: SessionState) => SessionState,
): Promise<void> {
  await setMeta(db, 'session_state', change(await getSessionState(db, sessionId)));
}

export type WorkoutItem = PlannedExercise & {
  /** Reps in reserve for this program week (§12). */
  rir: RirRange;
  /** Sets logged today for this exercise (warm-ups and work sets). */
  sets: SetLog[];
  /** Today-only swap applied. */
  swappedToday: boolean;
};

export type WorkoutData = {
  session: WorkoutSession;
  weekIndex: number;
  items: WorkoutItem[];
  exercisesById: Map<string, Exercise>;
};

/** Everything the workout screen needs, read in one go (used with useLiveQuery). */
export async function loadWorkout(db: KayaDB, sessionId: string): Promise<WorkoutData | null> {
  const session = await db.workout_session.get(sessionId);
  const profile = await getProfile(db);
  if (!session || !profile) return null;
  const state = await getSessionState(db, sessionId);
  const plan = session.program_day_id
    ? state.sets
      ? await loadDayPlan(db, session.program_day_id)
      : await fittedDayPlan(db, session.program_day_id, session.date)
    : null;
  const sets = await setsForSession(db, sessionId);
  const schedule = await scheduleOn(db, session.date);
  const week = schedule ? Math.max(1, weekIndex(schedule.start_date, session.date)) : 1;
  // The level of the program in force that day: after moving up, the rest of the week keeps
  // the old level's reps in reserve until the new program starts on Monday.
  const program = schedule ? await db.program.get(schedule.program_id) : undefined;
  const level = (program?.level as typeof profile.level | undefined) ?? profile.level;
  const allExercises = await db.exercise.toArray();
  const exercisesById = new Map(allExercises.map((e) => [e.id, e]));

  const items: WorkoutItem[] = [];
  for (const { pe, exercise: planned } of plan?.items ?? []) {
    const todayId = state.swaps[pe.id];
    const exercise = (todayId && exercisesById.get(todayId)) || planned;
    const [exState, setting, lastSets] = await Promise.all([
      db.exercise_state.get(exercise.id),
      db.exercise_setting.get(exercise.id),
      lastSessionSets(db, exercise.id, sessionId),
    ]);
    const fitted = state.sets?.[pe.id];
    const base = planExercise({
      programExercise: fitted ? { ...pe, sets: fitted } : pe,
      exercise,
      profile,
      state: exState,
      setting,
      lastSets,
    });
    const found = state.weights[exercise.id];
    items.push({
      ...base,
      rir: targetRir({ level, weekIndex: week, mechanic: exercise.mechanic }),
      weightKg: base.weightKg ?? found ?? null,
      needsStartingWeight: base.needsStartingWeight && found == null,
      hint:
        base.needsStartingWeight && found != null
          ? `Working weight: ${Number(found.toFixed(2))} kg${exercise.load === 'assisted' ? ' of help' : ''}. Aim for ${base.reps} reps on every set.`
          : base.hint,
      sets: sets.filter((s) => s.exercise_id === exercise.id),
      swappedToday: Boolean(todayId && todayId !== planned.id),
    });
  }
  return { session, weekIndex: week, items, exercisesById };
}

/** Earlier completed work sets for PRs (excluding today's session). */
export async function historyFor(
  db: KayaDB,
  exerciseId: string,
  sessionId: string,
): Promise<SetLog[]> {
  return (await workSetHistory(db, exerciseId)).filter((s) => s.session_id !== sessionId);
}

/** Start the workout for a (fitted) day plan and remember its set counts for this session. */
export async function startPlannedSession(db: KayaDB, plan: DayPlan): Promise<WorkoutSession> {
  const session = await startSession(db, { name: plan.day.name, programDayId: plan.day.id });
  const existing = await getSessionState(db, session.id);
  if (!existing.sets) {
    await updateSessionState(db, session.id, (st) => ({
      ...st,
      sets: Object.fromEntries(plan.items.map((i) => [i.pe.id, i.pe.sets])),
    }));
  }
  return session;
}

import { nowMs, timeZone, today } from '../../lib/clock';
import type { LocalDate } from '../../domain/localDate';
import { newId, type KayaDB } from '../db';
import { validate, type ExerciseStateRow, type SetLog, type WorkoutSession } from '../schema';
import { alive, putRow, softDelete } from './base';

export const RESUME_WINDOW_MS = 12 * 60 * 60 * 1000;

export async function startSession(
  db: KayaDB,
  input: {
    name: string;
    programDayId: string | null;
    isDeload?: boolean;
    bodyweightKg?: number | null;
  },
): Promise<WorkoutSession> {
  // Only one workout can be open: a second Start (double tap) returns the open one.
  const open = (await db.workout_session.toArray()).find((s) => s.ended_at == null);
  if (open) return open;
  // A workout is dated to the day it starts, even if it runs past midnight (RELIABILITY §1).
  return putRow(db, 'workout_session', {
    id: newId(),
    program_day_id: input.programDayId,
    date: today(),
    started_at: nowMs(),
    ended_at: null,
    tz: timeZone(),
    name: input.name,
    notes: '',
    is_deload: input.isDeload ? 1 : 0,
    feel: null,
    bodyweight_kg: input.bodyweightKg ?? null,
  });
}

export type SetInput = Omit<SetLog, 'id' | 'completed_at' | 'deleted_at'> & { id?: string };

/** Write-through: called on every tap of a set row. Completing a set stamps completed_at. */
export async function saveSet(db: KayaDB, input: SetInput): Promise<SetLog> {
  const existing = input.id ? await db.set_log.get(input.id) : undefined;
  return putRow(db, 'set_log', {
    ...input,
    id: input.id ?? newId(),
    completed_at: input.completed ? (existing?.completed_at ?? nowMs()) : null,
    deleted_at: existing?.deleted_at ?? null,
  });
}

export function deleteSet(db: KayaDB, id: string) {
  return softDelete(db, 'set_log', id);
}

export async function setsForSession(db: KayaDB, sessionId: string): Promise<SetLog[]> {
  const rows = await db.set_log.where('session_id').equals(sessionId).toArray();
  return rows
    .filter(alive)
    .sort((a, b) => a.exercise_id.localeCompare(b.exercise_id) || a.set_idx - b.set_idx);
}

/** Completed work sets for an exercise, oldest first (progression and PR history). */
export async function workSetHistory(db: KayaDB, exerciseId: string): Promise<SetLog[]> {
  const rows = await db.set_log
    .where('[exercise_id+completed_at]')
    .between([exerciseId, 0], [exerciseId, Number.MAX_SAFE_INTEGER])
    .toArray();
  return rows.filter((r) => alive(r) && r.completed === 1 && r.is_warmup === 0);
}

export type InProgress =
  | { kind: 'resume'; session: WorkoutSession; sets: SetLog[] }
  | { kind: 'stale'; session: WorkoutSession; sets: SetLog[] };

/**
 * RELIABILITY §2: a session with ended_at null is in progress. Started in the last 12 h →
 * "Resume workout?"; older → ask to finish or discard. Null when nothing is open.
 */
export async function findInProgress(db: KayaDB, now = nowMs()): Promise<InProgress | null> {
  const open = (await db.workout_session.orderBy('started_at').reverse().toArray()).find(
    (s) => s.ended_at == null,
  );
  if (!open) return null;
  const sets = await setsForSession(db, open.id);
  return {
    kind: now - open.started_at <= RESUME_WINDOW_MS ? 'resume' : 'stale',
    session: open,
    sets,
  };
}

/**
 * Finish a workout in one transaction: close the session and store the progression
 * results, so a crash can never leave half of it saved.
 */
export async function finishSession(
  db: KayaDB,
  sessionId: string,
  input: {
    notes?: string;
    feel?: WorkoutSession['feel'];
    states: Omit<ExerciseStateRow, 'updated_at'>[];
  },
): Promise<WorkoutSession> {
  const now = nowMs();
  const states = input.states.map((s) => validate('exercise_state', { ...s, updated_at: now }));
  return db.transaction('rw', db.workout_session, db.exercise_state, db.meta, async () => {
    const session = await db.workout_session.get(sessionId);
    if (!session) throw new Error(`No workout ${sessionId}`);
    const done = validate('workout_session', {
      ...session,
      ended_at: Math.max(now, session.started_at),
      notes: input.notes ?? session.notes,
      feel: input.feel ?? session.feel,
    });
    await db.workout_session.put(done);
    if (states.length) await db.exercise_state.bulkPut(states);
    await db.meta.delete('rest_timer');
    return done;
  });
}

/** Discard an abandoned workout and its sets. */
export async function discardSession(db: KayaDB, sessionId: string): Promise<void> {
  await db.transaction('rw', db.workout_session, db.set_log, async () => {
    await db.set_log.where('session_id').equals(sessionId).delete();
    await db.workout_session.delete(sessionId);
  });
}

export async function getExerciseState(
  db: KayaDB,
  exerciseId: string,
): Promise<ExerciseStateRow | undefined> {
  return db.exercise_state.get(exerciseId);
}

export async function sessionsBetween(
  db: KayaDB,
  from: string,
  to: string,
): Promise<WorkoutSession[]> {
  return db.workout_session.where('date').between(from, to, true, true).toArray();
}

export type LiftHistory = {
  exerciseId: string;
  sessions: number;
  sets: { date: LocalDate; weightKg: number; reps: number }[];
};

/**
 * Completed work sets (no warm-ups) of finished workouts, by lift, oldest first, with the
 * workout's date. Used by Progress → Strength. Lifts appear in order of first use.
 */
export async function liftHistory(db: KayaDB): Promise<LiftHistory[]> {
  const sessions = new Map(
    (await db.workout_session.toArray()).filter((s) => s.ended_at != null).map((s) => [s.id, s]),
  );
  const sets = (await db.set_log.toArray())
    .filter(
      (s) =>
        alive(s) &&
        s.completed === 1 &&
        s.is_warmup === 0 &&
        s.reps != null &&
        sessions.has(s.session_id),
    )
    .sort((a, b) => (a.completed_at ?? 0) - (b.completed_at ?? 0));
  const out = new Map<string, LiftHistory & { ids: Set<string> }>();
  for (const s of sets) {
    const session = sessions.get(s.session_id);
    if (!session) continue;
    const row = out.get(s.exercise_id) ?? {
      exerciseId: s.exercise_id,
      sessions: 0,
      sets: [],
      ids: new Set(),
    };
    row.ids.add(s.session_id);
    row.sets.push({ date: session.date, weightKg: s.weight_kg, reps: s.reps ?? 0 });
    out.set(s.exercise_id, row);
  }
  return [...out.values()].map(({ ids, ...r }) => ({ ...r, sessions: ids.size }));
}

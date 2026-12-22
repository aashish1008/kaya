import { nowMs } from '../../lib/clock';
import { daysBetween, isoWeekday, startOfWeekMonday, type LocalDate } from '../../domain/localDate';
import { METRIC, type UnitPrefs } from '../../domain/units';
import type { RestTimer } from '../../lib/restTimer';
import { newId, type KayaDB } from '../db';
import type {
  Exercise,
  ExerciseSetting,
  ExerciseStateRow,
  ProgramDay,
  ProgramExercise,
  ScheduleOverride,
  SetLog,
} from '../schema';
import { alive, putRow } from './base';
import { getMeta, setMeta } from './meta';

// ---- Moved and skipped sessions ------------------------------------------------------

export async function overridesBetween(
  db: KayaDB,
  from: LocalDate,
  to: LocalDate,
): Promise<ScheduleOverride[]> {
  const own = await db.schedule_override.where('date').between(from, to, true, true).toArray();
  const incoming = await db.schedule_override
    .where('to_date')
    .between(from, to, true, true)
    .toArray();
  const byId = new Map([...own, ...incoming].map((o) => [o.id, o]));
  return [...byId.values()];
}

/** Move a session to Sunday of the same week (the caller checks it's allowed). One row per date. */
export async function moveSession(
  db: KayaDB,
  date: LocalDate,
  programDayId: string,
  toDate: LocalDate,
): Promise<ScheduleOverride> {
  // RELIABILITY §1: only to the Sunday of the same week, later than the original day.
  const offset = daysBetween(date, toDate);
  if (
    isoWeekday(toDate) !== 7 ||
    offset < 1 ||
    offset > 6 ||
    startOfWeekMonday(date) !== startOfWeekMonday(toDate)
  ) {
    throw new Error('A session can only move to the Sunday of the same week');
  }
  const existing = await db.schedule_override.where('date').equals(date).first();
  return putRow(db, 'schedule_override', {
    id: existing?.id ?? newId(),
    date,
    kind: 'moved',
    program_day_id: programDayId,
    to_date: toDate,
    created_at: nowMs(),
  });
}

export async function skipSession(
  db: KayaDB,
  date: LocalDate,
  programDayId: string,
): Promise<ScheduleOverride> {
  const existing = await db.schedule_override.where('date').equals(date).first();
  return putRow(db, 'schedule_override', {
    id: existing?.id ?? newId(),
    date,
    kind: 'skipped',
    program_day_id: programDayId,
    to_date: null,
    created_at: nowMs(),
  });
}

/** Undo a move or skip: the session goes back to its planned day. */
export async function clearOverride(db: KayaDB, date: LocalDate): Promise<void> {
  await db.schedule_override.where('date').equals(date).delete();
}

// ---- Program days with "always use this" swaps applied --------------------------------

export type DayPlan = {
  day: ProgramDay;
  items: { pe: ProgramExercise; exercise: Exercise; swappedFrom: string | null }[];
};

export async function loadDayPlan(db: KayaDB, programDayId: string): Promise<DayPlan | null> {
  const day = await db.program_day.get(programDayId);
  if (!day) return null;
  const pes = (
    await db.program_exercise.where('program_day_id').equals(programDayId).toArray()
  ).sort((a, b) => a.order_idx - b.order_idx);
  const overrides = await db.program_exercise_override.bulkGet(pes.map((p) => p.id));
  const exerciseIds = pes.map((p, i) => overrides[i]?.exercise_id ?? p.exercise_id);
  const exercises = await db.exercise.bulkGet(exerciseIds);
  const items = pes.flatMap((pe, i) => {
    const exercise = exercises[i];
    if (!exercise) return [];
    const swapped = overrides[i] ? pe.exercise_id : null;
    return [{ pe, exercise, swappedFrom: swapped }];
  });
  return { day, items };
}

export async function alwaysUse(
  db: KayaDB,
  programExerciseId: string,
  exerciseId: string,
): Promise<void> {
  const pe = await db.program_exercise.get(programExerciseId);
  if (pe?.exercise_id === exerciseId) {
    await db.program_exercise_override.delete(programExerciseId);
    return;
  }
  await putRow(db, 'program_exercise_override', {
    program_exercise_id: programExerciseId,
    exercise_id: exerciseId,
    created_at: nowMs(),
  });
}

// ---- Starting weight ----------------------------------------------------------------

export async function getSetting(
  db: KayaDB,
  exerciseId: string,
): Promise<ExerciseSetting | undefined> {
  return db.exercise_setting.get(exerciseId);
}

/** The lightest setting on this machine (or smallest dumbbell), asked once per exercise. */
export async function saveLightest(
  db: KayaDB,
  exerciseId: string,
  lightestKg: number,
): Promise<ExerciseSetting> {
  return putRow(db, 'exercise_setting', {
    exercise_id: exerciseId,
    lightest_kg: lightestKg,
    updated_at: nowMs(),
  });
}

export async function statesFor(
  db: KayaDB,
  exerciseIds: string[],
): Promise<(ExerciseStateRow | undefined)[]> {
  return db.exercise_state.bulkGet(exerciseIds);
}

/** The completed work sets of the last finished session that included this exercise. */
export async function lastSessionSets(
  db: KayaDB,
  exerciseId: string,
  excludeSessionId?: string,
): Promise<SetLog[]> {
  const rows = (
    await db.set_log
      .where('[exercise_id+completed_at]')
      .between([exerciseId, 0], [exerciseId, Number.MAX_SAFE_INTEGER])
      .toArray()
  ).filter(
    (r) => alive(r) && r.completed === 1 && r.is_warmup === 0 && r.session_id !== excludeSessionId,
  );
  if (rows.length === 0) return [];
  const sessionIds = [...new Set(rows.map((r) => r.session_id))];
  const sessions = (await db.workout_session.bulkGet(sessionIds)).filter(
    (s): s is NonNullable<typeof s> => s != null && s.ended_at != null,
  );
  const latest = sessions.sort((a, b) => b.started_at - a.started_at)[0];
  if (!latest) return [];
  return rows.filter((r) => r.session_id === latest.id).sort((a, b) => a.set_idx - b.set_idx);
}

// ---- Preferences and timers kept in meta -----------------------------------------------

export async function getUnits(db: KayaDB): Promise<UnitPrefs> {
  return { ...METRIC, ...((await getMeta<Partial<UnitPrefs>>(db, 'units')) ?? {}) };
}

export async function setUnits(db: KayaDB, units: UnitPrefs): Promise<void> {
  await setMeta(db, 'units', units);
}

export type SessionMinutes = 45 | 60 | 75 | 90;
export const SESSION_MINUTES: readonly SessionMinutes[] = [45, 60, 75, 90];

/** Workout length the user chose (setup or Me); 60 until they choose. */
export async function getSessionMinutes(db: KayaDB): Promise<SessionMinutes> {
  const v = await getMeta<number>(db, 'session_minutes');
  return SESSION_MINUTES.includes(v as SessionMinutes) ? (v as SessionMinutes) : 60;
}

export async function setSessionMinutes(db: KayaDB, minutes: SessionMinutes): Promise<void> {
  await setMeta(db, 'session_minutes', minutes);
}

export async function getRestTimer(db: KayaDB): Promise<RestTimer | undefined> {
  return getMeta<RestTimer>(db, 'rest_timer');
}

export async function setRestTimer(db: KayaDB, timer: RestTimer | null): Promise<void> {
  if (timer) await setMeta(db, 'rest_timer', timer);
  else await db.meta.delete('rest_timer');
}

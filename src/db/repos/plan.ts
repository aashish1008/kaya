import { nowMs } from '../../lib/clock';
import {
  addDays,
  daysBetween,
  isoWeekday,
  startOfWeekMonday,
  type LocalDate,
} from '../../domain/localDate';
import { METRIC, type UnitPrefs } from '../../domain/units';
import type { RestTimer } from '../../lib/restTimer';
import { newId, type KayaDB } from '../db';
import type {
  CustomItem,
  Exercise,
  ExerciseSetting,
  ExerciseStateRow,
  ProgramDay,
  ProgramExercise,
  ScheduleOverride,
  SetLog,
} from '../schema';
import { validate } from '../schema';
import { defaultPrescription } from '../../domain/prescription';
import type { Level } from '../../domain/progression';
import { alive, putRow } from './base';
import { getMeta, setMeta } from './meta';
import { currentSchedule } from './profile';
import { currentWeekIndex, planWeek, swapOptions } from '../../lib/weekPlan';
import type { WeekPattern } from '../../lib/calendar';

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
  if (existing?.kind === 'swapped') throw new Error('Undo the swap first');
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
  if (existing?.kind === 'swapped') throw new Error('Undo the swap first');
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
  await db.transaction('rw', [db.schedule_override, db.workout_session], async () => {
    const row = await db.schedule_override.where('date').equals(date).first();
    // A swap is two rows: undoing either day puts both back (only its own partner row).
    if (row?.kind === 'swapped' && row.to_date) {
      const partner = await db.schedule_override
        .where('date')
        .equals(row.to_date)
        .filter((o) => o.kind === 'swapped' && o.to_date === date)
        .first();
      const pairs = [[date, row.program_day_id] as const];
      if (partner) pairs.push([partner.date, partner.program_day_id] as const);
      for (const [d, dayId] of pairs) {
        const done = await db.workout_session
          .where('date')
          .equals(d)
          .filter((x) => x.ended_at != null && x.program_day_id === dayId)
          .count();
        if (done) throw new Error('This swap is already done, so it stays');
      }
      await db.schedule_override
        .where('date')
        .equals(row.to_date)
        .filter((o) => o.kind === 'swapped' && o.to_date === date)
        .delete();
    }
    await db.schedule_override.where('date').equals(date).delete();
  });
}

/**
 * Swap the workouts of two days in the same program week (v1.2.0). Done workouts never swap;
 * missed ones may. Both rows are written in one transaction, or neither.
 */
export async function swapSessions(
  db: KayaDB,
  a: LocalDate,
  b: LocalDate,
  today: LocalDate,
): Promise<void> {
  await db.transaction('rw', [db.schedule, db.schedule_override, db.workout_session], async () => {
    const schedule = await currentSchedule(db);
    if (!schedule) throw new Error("These workouts can't be swapped");
    const index = currentWeekIndex(schedule.start_date, a);
    const from = addDays(schedule.start_date, (index - 1) * 7);
    const to = addDays(from, 6);
    const [sessions, overrides] = await Promise.all([
      db.workout_session.where('date').between(from, to, true, true).toArray(),
      overridesBetween(db, from, to),
    ]);
    const week = planWeek({
      pattern: schedule.week_pattern as WeekPattern,
      programStart: schedule.start_date,
      index,
      today,
      sessions,
      overrides,
    });
    if (sessions.some((x) => x.ended_at == null && (x.date === a || x.date === b))) {
      throw new Error('There is a workout in progress on one of these days');
    }
    const dayA = week.days.find((x) => x.date === a);
    const dayB = dayA && swapOptions(week, dayA, today).find((x) => x.date === b);
    if (!dayA?.dayId || !dayB?.dayId) throw new Error("These workouts can't be swapped");
    const at = nowMs();
    await db.schedule_override.bulkPut([
      validate('schedule_override', {
        id: newId(),
        date: a,
        kind: 'swapped',
        program_day_id: dayB.dayId,
        to_date: b,
        created_at: at,
      }),
      validate('schedule_override', {
        id: newId(),
        date: b,
        kind: 'swapped',
        program_day_id: dayA.dayId,
        to_date: a,
        created_at: at,
      }),
    ]);
  });
}

// ---- Program days with "always use this" swaps applied --------------------------------

export type DayPlan = {
  day: ProgramDay;
  items: { pe: ProgramExercise; exercise: Exercise; swappedFrom: string | null }[];
  /** True when the user has their own version of this day (program_day_custom). */
  custom: boolean;
};

/** Plan row id for an item of a customised day (stable while the exercise stays in the day). */
export const customPeId = (programDayId: string, exerciseId: string) =>
  `${programDayId}#${exerciseId}`;

const isCustomPeId = (id: string) => id.includes('#');

export class LastExerciseError extends Error {
  constructor() {
    super('A day needs at least one exercise.');
    this.name = 'LastExerciseError';
  }
}

async function seededItems(db: KayaDB, programDayId: string) {
  const pes = (
    await db.program_exercise.where('program_day_id').equals(programDayId).toArray()
  ).sort((a, b) => a.order_idx - b.order_idx);
  const overrides = await db.program_exercise_override.bulkGet(pes.map((p) => p.id));
  return pes.map((pe, i) => ({ pe, override: overrides[i] }));
}

export async function loadDayPlan(db: KayaDB, programDayId: string): Promise<DayPlan | null> {
  const day = await db.program_day.get(programDayId);
  if (!day) return null;
  const custom = await db.program_day_custom.get(programDayId);
  if (custom) {
    const exercises = await db.exercise.bulkGet(custom.items.map((c) => c.exercise_id));
    const items = custom.items.flatMap((c, i) => {
      const exercise = exercises[i];
      if (!exercise) return [];
      const pe: ProgramExercise = {
        ...c,
        id: customPeId(programDayId, c.exercise_id),
        program_day_id: programDayId,
        order_idx: i,
      };
      return [{ pe, exercise, swappedFrom: null }];
    });
    return { day, items, custom: true };
  }
  const seeded = await seededItems(db, programDayId);
  const exercises = await db.exercise.bulkGet(
    seeded.map((s) => s.override?.exercise_id ?? s.pe.exercise_id),
  );
  const items = seeded.flatMap(({ pe, override }, i) => {
    const exercise = exercises[i];
    if (!exercise) return [];
    return [{ pe, exercise, swappedFrom: override ? pe.exercise_id : null }];
  });
  return { day, items, custom: false };
}

// ---- The user's own version of a day (v0.5.2) ------------------------------------------

function itemOf(pe: ProgramExercise, exerciseId: string): CustomItem {
  return {
    exercise_id: exerciseId,
    sets: pe.sets,
    rep_min: pe.rep_min,
    rep_max: pe.rep_max,
    target_rir: pe.target_rir,
    rest_sec: pe.rest_sec,
    progression: pe.progression,
    is_time_based: pe.is_time_based,
  };
}

async function saveCustom(db: KayaDB, programDayId: string, items: CustomItem[]) {
  await putRow(db, 'program_day_custom', {
    program_day_id: programDayId,
    items,
    updated_at: nowMs(),
  });
}

/**
 * Set counts of the day as shown (fitted to the workout length), by exercise id. The first edit
 * copies them, so editing one exercise never silently changes the others' sets.
 */
export type FittedSets = Readonly<Record<string, number>>;

/** The day's custom list, starting it from the current suggested list (swaps applied). */
export async function startCustomDay(
  db: KayaDB,
  programDayId: string,
  fitted: FittedSets = {},
): Promise<CustomItem[]> {
  const existing = await db.program_day_custom.get(programDayId);
  if (existing) return existing.items;
  const items = (await seededItems(db, programDayId)).map(({ pe, override }) => {
    const item = itemOf(pe, override?.exercise_id ?? pe.exercise_id);
    const sets = fitted[item.exercise_id];
    return sets ? { ...item, sets } : item;
  });
  await saveCustom(db, programDayId, items);
  return items;
}

export async function removeFromDay(
  db: KayaDB,
  programDayId: string,
  exerciseId: string,
  fitted?: FittedSets,
): Promise<void> {
  return removeManyFromDay(db, programDayId, [exerciseId], fitted);
}

/** Remove several exercises in one save; a day always keeps at least one. */
export async function removeManyFromDay(
  db: KayaDB,
  programDayId: string,
  exerciseIds: readonly string[],
  fitted?: FittedSets,
): Promise<void> {
  const items = await startCustomDay(db, programDayId, fitted);
  const drop = new Set(exerciseIds);
  const next = items.filter((i) => !drop.has(i.exercise_id));
  if (next.length === items.length) return;
  if (next.length === 0) throw new LastExerciseError();
  await saveCustom(db, programDayId, next);
}

export async function addToDay(
  db: KayaDB,
  programDayId: string,
  exercise: Exercise,
  level: Level,
  fitted?: FittedSets,
): Promise<void> {
  return addManyToDay(db, programDayId, [exercise], level, fitted);
}

/** Add several exercises at the end, in the order picked, in one save (duplicates skipped). */
export async function addManyToDay(
  db: KayaDB,
  programDayId: string,
  exercises: readonly Exercise[],
  level: Level,
  fitted?: FittedSets,
): Promise<void> {
  const items = await startCustomDay(db, programDayId, fitted);
  const have = new Set(items.map((i) => i.exercise_id));
  const added = exercises
    .filter((e, i) => !have.has(e.id) && exercises.findIndex((x) => x.id === e.id) === i)
    .map((e) => ({ exercise_id: e.id, ...defaultPrescription(e, level) }));
  if (!added.length) return;
  await saveCustom(db, programDayId, [...items, ...added]);
}

export async function moveInDay(
  db: KayaDB,
  programDayId: string,
  exerciseId: string,
  dir: -1 | 1,
  fitted?: FittedSets,
): Promise<void> {
  const items = [...(await startCustomDay(db, programDayId, fitted))];
  const i = items.findIndex((x) => x.exercise_id === exerciseId);
  const a = items[i];
  const b = items[i + dir];
  if (i < 0 || !a || !b) return;
  items[i] = b;
  items[i + dir] = a;
  await saveCustom(db, programDayId, items);
}

/** Back to the suggested day. */
export async function resetDay(db: KayaDB, programDayId: string): Promise<void> {
  await db.program_day_custom.delete(programDayId);
}

export async function alwaysUse(
  db: KayaDB,
  programExerciseId: string,
  exerciseId: string,
): Promise<void> {
  if (isCustomPeId(programExerciseId)) {
    const [dayId, fromId] = programExerciseId.split('#') as [string, string];
    const items = await startCustomDay(db, dayId);
    if (items.some((i) => i.exercise_id === exerciseId)) return;
    await saveCustom(
      db,
      dayId,
      items.map((i) => (i.exercise_id === fromId ? { ...i, exercise_id: exerciseId } : i)),
    );
    return;
  }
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

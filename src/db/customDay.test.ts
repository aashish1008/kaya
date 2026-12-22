import { exportAll, exportToJson, importAll, parseImport } from './backup/exportImport';
import { SCHEMA_VERSION } from './db';
import exercisesJson from '../../data/exercises.json';
import foodsJson from '../../data/foods.json';
import programsJson from '../../data/programs.json';
import {
  addToDay,
  alwaysUse,
  getSessionMinutes,
  LastExerciseError,
  loadDayPlan,
  moveInDay,
  removeFromDay,
  resetDay,
  setSessionMinutes,
  startCustomDay,
} from './repos/plan';
import { programDayCustomSchema } from './schema';
import { seedDatabase } from './seed';
import { setupTestDb } from './testing';

const getDb = setupTestDb();

const item = {
  exercise_id: 'pec_deck',
  sets: 3,
  rep_min: 12,
  rep_max: 15,
  target_rir: 2,
  rest_sec: 75,
  progression: 'double' as const,
  is_time_based: 0 as const,
};

describe('custom days storage (v0.5.2)', () => {
  it('opens at schema version 3 with program_day_custom', async () => {
    const db = getDb();
    expect(SCHEMA_VERSION).toBe(3);
    expect(db.tables.map((t) => t.name)).toContain('program_day_custom');
  });

  it('programDayCustomSchema rejects 0 items and sets 7', () => {
    const base = { program_day_id: 'fb_a', updated_at: 1 };
    expect(programDayCustomSchema.safeParse({ ...base, items: [item] }).success).toBe(true);
    expect(programDayCustomSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(
      programDayCustomSchema.safeParse({ ...base, items: [{ ...item, sets: 7 }] }).success,
    ).toBe(false);
  });

  it('getSessionMinutes defaults to 60 and round-trips 75', async () => {
    const db = getDb();
    expect(await getSessionMinutes(db)).toBe(60);
    await setSessionMinutes(db, 75);
    expect(await getSessionMinutes(db)).toBe(75);
  });

  it('export includes program_day_custom rows', async () => {
    const db = getDb();
    await db.program_day_custom.put({ program_day_id: 'fb_a', items: [item], updated_at: 1 });
    const file = await exportAll(db);
    expect(file.tables.program_day_custom).toEqual([
      { program_day_id: 'fb_a', items: [item], updated_at: 1 },
    ]);
  });

  it('a backup without program_day_custom or session_minutes imports and leaves days suggested at 60 min', async () => {
    const db = getDb();
    await seedDatabase(db);
    const file = await exportAll(db);
    delete file.tables.program_day_custom;
    const old = JSON.parse(exportToJson(file)) as { version: number };
    old.version = 2;
    const parsed = parseImport(JSON.stringify(old));
    if (!parsed.ok) throw new Error(parsed.reason);
    await importAll(db, parsed.value);
    expect(await db.program_day_custom.count()).toBe(0);
    expect(await getSessionMinutes(db)).toBe(60);
  });
});

describe('customised days in the data layer', () => {
  const ids = async (db: ReturnType<typeof getDb>, day: string) =>
    (await loadDayPlan(db, day))?.items.map((i) => i.exercise.id);

  it('a custom day replaces seeded rows in loadDayPlan', async () => {
    const db = getDb();
    await seedDatabase(db);
    await startCustomDay(db, 'fb_a');
    await removeFromDay(db, 'fb_a', 'plank');
    const plan = await loadDayPlan(db, 'fb_a');
    expect(plan?.custom).toBe(true);
    expect(plan?.items.map((i) => i.exercise.id)).not.toContain('plank');
    expect(plan?.items[0]?.pe).toMatchObject({
      id: 'fb_a#machine_chest_press',
      program_day_id: 'fb_a',
      order_idx: 0,
      exercise_id: 'machine_chest_press',
    });
    expect((await loadDayPlan(db, 'fb_b'))?.custom).toBe(false);
  });

  it('removing the last exercise throws LastExerciseError', async () => {
    const db = getDb();
    await seedDatabase(db);
    const all = (await ids(db, 'cardio_core')) ?? [];
    await startCustomDay(db, 'cardio_core');
    for (const id of all.slice(1)) await removeFromDay(db, 'cardio_core', id);
    await expect(removeFromDay(db, 'cardio_core', all[0]!)).rejects.toBeInstanceOf(
      LastExerciseError,
    );
  });

  it('the first edit keeps the fitted set counts it is given', async () => {
    const db = getDb();
    await seedDatabase(db);
    const [first, ...rest] = (await ids(db, 'fb_a'))!;
    // The day on screen was fitted to the workout length: the first exercise grew to 5 sets.
    await removeFromDay(db, 'fb_a', rest.at(-1)!, { [first!]: 5 });
    const plan = await loadDayPlan(db, 'fb_a');
    expect(plan?.items[0]?.pe.sets).toBe(5);
  });

  it('addToDay appends with defaults and ignores a duplicate', async () => {
    const db = getDb();
    await seedDatabase(db);
    const fly = (await db.exercise.get('cable_fly'))!;
    await addToDay(db, 'fb_a', fly, 'beginner');
    await addToDay(db, 'fb_a', fly, 'beginner');
    const plan = await loadDayPlan(db, 'fb_a');
    expect(plan?.items.filter((i) => i.exercise.id === 'cable_fly')).toHaveLength(1);
    expect(plan?.items.at(-1)?.pe).toMatchObject({ sets: 3, rep_min: 10, rep_max: 15 });
  });

  it('moveInDay swaps neighbours and clamps at the ends', async () => {
    const db = getDb();
    await seedDatabase(db);
    const before = (await ids(db, 'fb_a'))!;
    await moveInDay(db, 'fb_a', before[1]!, -1);
    expect((await ids(db, 'fb_a'))!.slice(0, 2)).toEqual([before[1], before[0]]);
    await moveInDay(db, 'fb_a', before[1]!, -1); // already first
    expect((await ids(db, 'fb_a'))![0]).toBe(before[1]);
  });

  it('resetDay restores the seeded list', async () => {
    const db = getDb();
    await seedDatabase(db);
    const seeded = await ids(db, 'fb_a');
    await startCustomDay(db, 'fb_a');
    await removeFromDay(db, 'fb_a', 'plank');
    await resetDay(db, 'fb_a');
    expect(await ids(db, 'fb_a')).toEqual(seeded);
    expect((await loadDayPlan(db, 'fb_a'))?.custom).toBe(false);
  });

  it('re-seeding leaves program_day_custom untouched', async () => {
    const db = getDb();
    await seedDatabase(db);
    await startCustomDay(db, 'fb_a');
    await removeFromDay(db, 'fb_a', 'plank');
    const row = await db.program_day_custom.get('fb_a');
    const bumped = { ...programsJson, version: programsJson.version + 1 };
    await seedDatabase(db, { exercises: exercisesJson, programs: bumped, foods: foodsJson });
    expect(await db.program_day_custom.get('fb_a')).toEqual(row);
  });

  it('alwaysUse on a custom item swaps it in the list', async () => {
    const db = getDb();
    await seedDatabase(db);
    await startCustomDay(db, 'fb_a');
    await alwaysUse(db, 'fb_a#machine_chest_press', 'db_bench_press');
    const plan = await loadDayPlan(db, 'fb_a');
    expect(plan?.items[0]?.exercise.id).toBe('db_bench_press');
    expect(plan?.items[0]?.pe.id).toBe('fb_a#db_bench_press');
  });

  it('set_log rows for a removed exercise remain in history', async () => {
    const db = getDb();
    await seedDatabase(db);
    await db.set_log.put({
      id: 's1',
      session_id: 'x',
      exercise_id: 'plank',
      set_idx: 0,
      is_warmup: 0,
      weight_kg: 0,
      reps: null,
      seconds: 40,
      rir: null,
      completed: 1,
      completed_at: 1,
    } as never);
    await startCustomDay(db, 'fb_a');
    await removeFromDay(db, 'fb_a', 'plank');
    expect(await db.set_log.get('s1')).toBeDefined();
  });
});

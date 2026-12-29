import { localDate as d } from '../domain/localDate';
import { getProfile, saveProfile } from './repos/profile';
import {
  alwaysUse,
  clearOverride,
  getRestTimer,
  getUnits,
  lastSessionSets,
  loadDayPlan,
  moveSession,
  overridesBetween,
  saveLightest,
  setRestTimer,
  setUnits,
  skipSession,
  swapSessions,
} from './repos/plan';
import { exportAll, exportToJson, importAll, parseImport } from './backup/exportImport';
import { onboardTestUser } from './testing';
import { finishSession, saveSet, startSession } from './repos/training';
import { RESET_CONFIRM_WORD, resetApp } from './reset';
import { seedDatabase } from './seed';
import { setupTestDb } from './testing';

const getDb = setupTestDb();

describe('moves and skips', () => {
  it('one override per date; clear puts it back', async () => {
    const db = getDb();
    await moveSession(db, d('2026-12-25'), 'split_chest_tri_2', d('2026-12-27'));
    await skipSession(db, d('2026-12-25'), 'split_chest_tri_2');
    const list = await overridesBetween(db, d('2026-12-21'), d('2026-12-27'));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'skipped', to_date: null });
    await expect(moveSession(db, d('2026-12-25'), 'x', d('2026-12-26'))).rejects.toThrow(
      'Sunday of the same week',
    );
    await expect(moveSession(db, d('2026-12-25'), 'x', d('2027-01-03'))).rejects.toThrow(
      'Sunday of the same week',
    );
    await clearOverride(db, d('2026-12-25'));
    expect(await overridesBetween(db, d('2026-12-21'), d('2026-12-27'))).toEqual([]);
  });
});

describe('swapping two workouts in a week', () => {
  const MON = d('2026-12-21');
  const TUE = d('2026-12-22');

  it('writes both days, and Undo on either day puts both back', async () => {
    const db = getDb();
    await onboardTestUser(db);
    await swapSessions(db, MON, TUE, MON);
    const rows = await overridesBetween(db, MON, d('2026-12-27'));
    expect(rows.map((r) => [r.date, r.kind, r.program_day_id, r.to_date]).sort()).toEqual([
      ['2026-12-21', 'swapped', 'split_back_bi', '2026-12-22'],
      ['2026-12-22', 'swapped', 'split_chest_tri', '2026-12-21'],
    ]);
    await clearOverride(db, TUE);
    expect(await overridesBetween(db, MON, d('2026-12-27'))).toEqual([]);
  });

  it('refuses a done workout and writes nothing', async () => {
    const db = getDb();
    await onboardTestUser(db);
    const s = await startSession(db, { name: 'Back + Biceps', programDayId: 'split_back_bi' });
    await db.workout_session.update(s.id, { date: TUE, ended_at: 1 });
    await expect(swapSessions(db, MON, TUE, d('2026-12-23'))).rejects.toThrow("can't be swapped");
    expect(await overridesBetween(db, MON, d('2026-12-27'))).toEqual([]);
  });

  it('Skip and Move to Sunday are refused on a swapped day; undo leaves other rows alone', async () => {
    const db = getDb();
    await onboardTestUser(db);
    await swapSessions(db, MON, TUE, MON);
    await expect(skipSession(db, MON, 'split_back_bi')).rejects.toThrow('Undo the swap first');
    await expect(moveSession(db, MON, 'split_back_bi', d('2026-12-27'))).rejects.toThrow(
      'Undo the swap first',
    );
    expect(await overridesBetween(db, MON, d('2026-12-27'))).toHaveLength(2);
    // A skip elsewhere in the week survives undoing the swap.
    await skipSession(db, d('2026-12-24'), 'split_shoulders_abs');
    await clearOverride(db, MON);
    expect((await overridesBetween(db, MON, d('2026-12-27'))).map((r) => r.kind)).toEqual([
      'skipped',
    ]);
  });

  it('no swap or undo while a workout on one of those days is in progress', async () => {
    const db = getDb();
    await onboardTestUser(db);
    const s = await startSession(db, { name: 'Chest + Triceps', programDayId: 'split_chest_tri' });
    await db.workout_session.update(s.id, { date: MON });
    await expect(swapSessions(db, MON, TUE, MON)).rejects.toThrow('workout in progress');
  });

  it('a swap whose workout is already done cannot be undone', async () => {
    const db = getDb();
    await onboardTestUser(db);
    // Back + Biceps trained on Monday, then swapped onto Monday: Monday is now done.
    const s = await startSession(db, { name: 'Back + Biceps', programDayId: 'split_back_bi' });
    await db.workout_session.update(s.id, { date: MON, ended_at: 1 });
    await swapSessions(db, MON, TUE, MON);
    await expect(clearOverride(db, MON)).rejects.toThrow('already done');
    await expect(clearOverride(db, TUE)).rejects.toThrow('already done');
    expect(await overridesBetween(db, MON, d('2026-12-27'))).toHaveLength(2);
  });

  it('a backup keeps the swap', async () => {
    const db = getDb();
    await onboardTestUser(db);
    await swapSessions(db, MON, TUE, MON);
    const parsed = parseImport(exportToJson(await exportAll(db)));
    if (!parsed.ok) throw new Error(parsed.reason);
    await importAll(db, parsed.value);
    expect(await overridesBetween(db, MON, d('2026-12-27'))).toHaveLength(2);
  });
});

describe('day plans and swaps', () => {
  it('loads exercises in order and applies "always use this"', async () => {
    const db = getDb();
    await seedDatabase(db);
    const before = await loadDayPlan(db, 'split_chest_tri');
    expect(before?.items.map((i) => i.exercise.id)[1]).toBe('incline_db_press');
    await alwaysUse(db, 'split_chest_tri:1', 'incline_machine_press');
    const after = await loadDayPlan(db, 'split_chest_tri');
    expect(after?.items[1]).toMatchObject({ swappedFrom: 'incline_db_press' });
    expect(after?.items[1]?.exercise.id).toBe('incline_machine_press');
    await alwaysUse(db, 'split_chest_tri:1', 'incline_db_press'); // back to the original
    expect((await loadDayPlan(db, 'split_chest_tri'))?.items[1]?.swappedFrom).toBeNull();
  });

  it('last session sets come from the latest finished workout only', async () => {
    const db = getDb();
    const a = await startSession(db, { name: 'A', programDayId: null });
    await saveSet(db, {
      session_id: a.id,
      exercise_id: 'leg_press',
      set_idx: 0,
      is_warmup: 0,
      weight_kg: 80,
      reps: 10,
      seconds: null,
      rir: 2,
      completed: 1,
    });
    await finishSession(db, a.id, { states: [] });
    const b = await startSession(db, { name: 'B', programDayId: null });
    await saveSet(db, {
      session_id: b.id,
      exercise_id: 'leg_press',
      set_idx: 0,
      is_warmup: 0,
      weight_kg: 90,
      reps: 10,
      seconds: null,
      rir: 2,
      completed: 1,
    });
    expect((await lastSessionSets(db, 'leg_press')).map((s) => s.weight_kg)).toEqual([80]);
  });
});

describe('settings kept in the database', () => {
  it('lightest setting, units and the rest timer', async () => {
    const db = getDb();
    await saveLightest(db, 'machine_chest_press', 10);
    await expect(saveLightest(db, 'machine_chest_press', 600)).rejects.toThrow('lightest_kg');
    expect((await db.exercise_setting.get('machine_chest_press'))?.lightest_kg).toBe(10);
    expect(await getUnits(db)).toEqual({ length: 'cm', weight: 'kg', height: 'cm' });
    await setUnits(db, { length: 'in', weight: 'kg' });
    expect((await getUnits(db)).length).toBe('in');
    await setRestTimer(db, { sessionId: 's', exerciseId: 'e', endsAt: 5, totalSec: 120 });
    expect(await getRestTimer(db)).toMatchObject({ endsAt: 5 });
    await setRestTimer(db, null);
    expect(await getRestTimer(db)).toBeUndefined();
  });
});

describe('reset app', () => {
  it('removes every piece of data, then reloads the exercise and food lists', async () => {
    const db = getDb();
    await seedDatabase(db);
    await saveProfile(db, {
      name: 'Me',
      birth_date: d('1996-06-01'),
      sex: 'male',
      height_cm: 175,
      activity_level: 2,
      diet_type: 'egg',
      training_days: 6,
      checkin_weekday: 0,
      db_increment_kg: 2.5,
      bb_upper_increment_kg: 2.5,
      bb_lower_increment_kg: 5,
      machine_increment_kg: 5,
      level: 'beginner',
      level_started_on: d('2026-12-14'),
      equipment: ['machines'],
    });
    const store = new Map<string, string>([
      ['kaya.installGuideDismissed', '1'],
      ['other.app', 'keep'],
    ]);
    const storage = {
      get length() {
        return store.size;
      },
      key: (i: number) => [...store.keys()][i] ?? null,
      removeItem: (k: string) => void store.delete(k),
    };
    await resetApp(db, storage);
    expect(await getProfile(db)).toBeUndefined();
    expect(await db.exercise.count()).toBe(70);
    expect(await db.food.count()).toBe(251);
    expect([...store.keys()]).toEqual(['other.app']);
    expect(RESET_CONFIRM_WORD).toBe('RESET');
  });
});

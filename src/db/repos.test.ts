import { localDate as d } from '../domain/localDate';
import { fixedClock, nowMs, setClock } from '../lib/clock';
import { PURGE_AFTER_MS, purgeDeleted } from './repos/base';
import { deleteWeight, saveMeasurement, saveWeight, weights } from './repos/body';
import {
  deleteFoodLog,
  foodLogFor,
  logFood,
  logMealTemplate,
  nutrientsFor,
  quickAdd,
  saveMealTemplate,
} from './repos/food';
import { DIAGNOSTICS_KEPT, listDiagnostics, logDiagnostic } from './repos/meta';
import { addTargets, getProfile, saveProfile, targetsOn, type ProfileInput } from './repos/profile';
import { ValidationError } from './schema';
import { seedDatabase } from './seed';
import { setupTestDb } from './testing';

const getDb = setupTestDb();
const TODAY = d('2026-12-21');

const profile: ProfileInput = {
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
  equipment: ['machines', 'dumbbells'],
};

describe('validation on every write (RELIABILITY §3)', () => {
  it('rejects out-of-range values with a clear message and writes nothing', async () => {
    const db = getDb();
    await expect(saveWeight(db, TODAY, 251)).rejects.toBeInstanceOf(ValidationError);
    await expect(saveWeight(db, TODAY, 29)).rejects.toThrow('weight_kg');
    await expect(saveProfile(db, { ...profile, height_cm: 300 })).rejects.toThrow('height_cm');
    await expect(
      saveMeasurement(db, {
        date: TODAY,
        waist_navel_cm: 40,
        neck_cm: null,
        chest_cm: null,
        arm_cm: null,
        thigh_cm: null,
        hips_cm: null,
        notes: '',
      }),
    ).rejects.toThrow('waist_navel_cm');
    await expect(saveWeight(db, '2026-02-30' as never, 80)).rejects.toThrow('date');
    expect(await db.weight_log.count()).toBe(0);
  });
});

describe('profile and targets', () => {
  it('keeps one profile row and its created_at', async () => {
    const db = getDb();
    const first = await saveProfile(db, profile);
    setClock(fixedClock('2026-12-22T07:00', 'Asia/Kolkata'));
    const second = await saveProfile(db, { ...profile, name: 'Me again' });
    expect(second.created_at).toBe(first.created_at);
    expect(second.updated_at).toBeGreaterThan(first.updated_at);
    expect((await getProfile(db))?.name).toBe('Me again');
    expect(await db.profile.count()).toBe(1);
  });

  it('the latest effective targets on or before a date win', async () => {
    const db = getDb();
    const base = {
      protein_g: 160,
      carbs_g: 215,
      fat_g: 55,
      fibre_g: 30,
      steps: 7000,
      tdee_estimate: 2405,
      reason: '',
    };
    await addTargets(db, { ...base, effective_from: d('2026-12-14'), kcal: 1970 });
    await addTargets(db, { ...base, effective_from: d('2027-01-10'), kcal: 1820 });
    expect((await targetsOn(db, TODAY))?.kcal).toBe(1970);
    expect((await targetsOn(db, d('2027-01-10')))?.kcal).toBe(1820);
    expect(await targetsOn(db, d('2026-12-01'))).toBeUndefined();
  });
});

describe('weight, soft delete and purge', () => {
  it('one weigh-in per date; a second one replaces it', async () => {
    const db = getDb();
    await saveWeight(db, TODAY, 80.4);
    await saveWeight(db, TODAY, 80.1);
    expect((await weights(db)).map((w) => w.weight_kg)).toEqual([80.1]);
  });

  it('delete hides the row, undo brings it back', async () => {
    const db = getDb();
    const w = await saveWeight(db, TODAY, 80.4);
    const { undo } = await deleteWeight(db, w.id);
    expect(await weights(db)).toEqual([]);
    await undo();
    expect((await weights(db)).map((x) => x.id)).toEqual([w.id]);
  });

  it('purges rows deleted more than 30 days ago only', async () => {
    const db = getDb();
    const old = await saveWeight(db, d('2026-11-01'), 81);
    const recent = await saveWeight(db, TODAY, 80);
    await deleteWeight(db, old.id);
    await deleteWeight(db, recent.id);
    expect(await purgeDeleted(db, nowMs() + PURGE_AFTER_MS - 1)).toBe(0);
    await db.weight_log.update(old.id, { deleted_at: nowMs() - PURGE_AFTER_MS - 1 });
    expect(await purgeDeleted(db)).toBe(1);
    expect(await db.weight_log.get(old.id)).toBeUndefined();
    expect(await db.weight_log.get(recent.id)).toBeTruthy();
  });
});

describe('food log', () => {
  it('snapshots macros, so editing the food later never rewrites history', async () => {
    const db = getDb();
    await seedDatabase(db);
    const chicken = (await db.food.get('food_chicken_breast'))!;
    const log = await logFood(db, { date: TODAY, meal: 'lunch', food: chicken, grams: 150 });
    expect(log).toMatchObject({
      kcal: 248,
      protein_g: 46.5,
      fat_g: 5.4,
      name_snapshot: 'Chicken breast',
    });
    await db.food.update(chicken.id, { kcal: 999 });
    expect((await foodLogFor(db, TODAY))[0]?.kcal).toBe(248);
  });

  it('per-serving foods scale by serving grams', async () => {
    const db = getDb();
    await seedDatabase(db);
    const dosa = (await db.food.get('food_dosa_plain'))!;
    expect(nutrientsFor(dosa, 160)).toMatchObject({ kcal: 266, protein_g: 5.4 });
  });

  it('rejects 0 g and more than 3,000 g', async () => {
    const db = getDb();
    await seedDatabase(db);
    const chicken = (await db.food.get('food_chicken_breast'))!;
    await expect(
      logFood(db, { date: TODAY, meal: 'lunch', food: chicken, grams: 0 }),
    ).rejects.toThrow('grams');
    await expect(
      logFood(db, { date: TODAY, meal: 'lunch', food: chicken, grams: 3001 }),
    ).rejects.toThrow('grams');
  });

  it('delete + undo, quick-add and saved meals', async () => {
    const db = getDb();
    await seedDatabase(db);
    const q = await quickAdd(db, {
      date: TODAY,
      meal: 'snack',
      name: 'Protein bar',
      kcal: 200,
      protein_g: 20,
      carbs_g: 20,
      fat_g: 7,
      fibre_g: 3,
    });
    const { undo } = await deleteFoodLog(db, q.id);
    expect(await foodLogFor(db, TODAY)).toEqual([]);
    await undo();
    expect(await foodLogFor(db, TODAY)).toHaveLength(1);

    const t = await saveMealTemplate(db, 'My usual breakfast', [
      { foodId: 'food_dosa_plain', grams: 160 },
      { foodId: 'food_chicken_breast', grams: 100 },
    ]);
    const logged = await logMealTemplate(db, t.id, TODAY, 'breakfast');
    expect(logged).toHaveLength(2);
    expect(await foodLogFor(db, TODAY)).toHaveLength(3);
  });
});

describe('diagnostics', () => {
  it('keeps the last 200 errors and never throws', async () => {
    const db = getDb();
    for (let i = 0; i < DIAGNOSTICS_KEPT + 5; i++) {
      setClock({ nowMs: () => 1_000_000 + i, timeZone: () => 'Asia/Kolkata' });
      await logDiagnostic(db, new Error(`e${i}`));
    }
    const list = await listDiagnostics(db);
    expect(list).toHaveLength(DIAGNOSTICS_KEPT);
    expect(list[0]?.message).toBe(`e${DIAGNOSTICS_KEPT + 4}`);
    await db.close();
    await expect(logDiagnostic(db, 'after close')).resolves.toBeUndefined();
  });
});

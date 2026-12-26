import exercisesJson from '../../data/exercises.json';
import programsJson from '../../data/programs.json';
import foodsJson from '../../data/foods.json';
import { getMeta } from './repos/meta';
import { logFood, saveMealTemplate, setFavourite } from './repos/food';
import { localDate } from '../domain/localDate';
import { buildSeedRows, seedDatabase, seedFoodId } from './seed';
import { setupTestDb } from './testing';
import { validate } from './schema';

const getDb = setupTestDb();

describe('seed data', () => {
  it('maps every seed file into valid rows with stable ids', () => {
    const rows = buildSeedRows();
    expect(rows.exercises).toHaveLength(70);
    expect(rows.exercises.every((e) => e.cues.split('\n').length === 3)).toBe(true);
    expect(
      rows.exercises.every(
        (e) => e.howto && e.howto.steps.length >= 2 && e.howto.mistakes.length >= 2,
      ),
    ).toBe(true);
    expect(rows.programs.map((p) => p.id)).toEqual([
      'beginner_alt',
      'intermediate_ul',
      'advanced_ppl',
    ]);
    expect(rows.foods).toHaveLength(251);
    expect(seedFoodId('Dosa, plain')).toBe('food_dosa_plain');
    const sprouts = rows.foods.find((f) => f.name === 'Moong sprouts');
    expect(sprouts).toMatchObject({
      verified: 0,
      check_note: '4P+4C+9F=37 vs kcal 30',
      is_seed: 1,
    });
    const plank = rows.programExercises.find((pe) => pe.exercise_id === 'plank');
    expect(plank?.is_time_based).toBe(1);
    expect(rows.programs[0]?.week_pattern).toBeTruthy();
    expect(rows.days.find((d) => d.id === 'cardio_core')?.cardio).toMatchObject({ kind: 'liss' });
  });

  it('seed foods keep units and aliases from foods.json; old rows without units still validate', () => {
    const foods = {
      ...foodsJson,
      foods: foodsJson.foods.map((f) =>
        f.name === 'Paneer, full-fat'
          ? { ...f, aliases: 'cottage cheese', units: [{ name: 'cube', g: 20 }] }
          : f,
      ),
    };
    const rows = buildSeedRows({ exercises: exercisesJson, programs: programsJson, foods });
    const paneer = rows.foods.find((f) => f.name === 'Paneer, full-fat');
    expect(paneer).toMatchObject({ aliases: 'cottage cheese', units: [{ name: 'cube', g: 20 }] });
    expect(rows.foods.find((f) => f.name === 'Rohu, raw')?.units).toEqual([]);
    const old: Record<string, unknown> = { ...paneer };
    delete old.units;
    expect(validate('food', old).units).toEqual([]);
    expect(() => validate('food', { ...old, units: [{ name: 'cube', g: 0 }] })).toThrow();
  });

  it('seeds on first launch, then is a no-op', async () => {
    const db = getDb();
    expect(await seedDatabase(db)).toBe('seeded');
    expect(await db.exercise.count()).toBe(70);
    expect(await db.food.count()).toBe(251);
    expect(await db.program_day.where('program_id').equals('beginner_alt').count()).toBe(10);
    expect(await getMeta(db, 'seed_version')).toBe('exercises@5+programs@4+foods@4');
    expect(await seedDatabase(db)).toBe('up_to_date');
    expect(await db.food.count()).toBe(251);
  });

  it('re-seeds when a data file changes, keeping favourites and custom rows', async () => {
    const db = getDb();
    await seedDatabase(db);
    await setFavourite(db, 'food_dosa_plain', true);
    await db.exercise.put({ ...(await db.exercise.get('plank'))!, id: 'my_custom', is_custom: 1 });

    const bumped = { ...foodsJson, version: foodsJson.version + 1 };
    expect(
      await seedDatabase(db, { exercises: exercisesJson, programs: programsJson, foods: bumped }),
    ).toBe('seeded');
    expect((await db.food.get('food_dosa_plain'))?.is_favourite).toBe(1);
    expect(await db.exercise.get('my_custom')).toBeTruthy();
  });

  it('a renamed seed food (was: old name) keeps favourite, logs and saved meals; the old row goes', async () => {
    const db = getDb();
    await seedDatabase(db);
    // Simulate the old data: the food under its previous name.
    const foods = (foodsJson as { foods: { name: string; was?: string[] }[] }).foods;
    const oldFile = {
      ...foodsJson,
      version: foodsJson.version - 1,
      foods: foods.map(({ was, ...f }) => (was?.includes('Carrot') ? { ...f, name: 'Carrot' } : f)),
    };
    await seedDatabase(db, { exercises: exercisesJson, programs: programsJson, foods: oldFile });
    const old = (await db.food.get('food_carrot'))!;
    expect(old).toBeTruthy();
    await setFavourite(db, 'food_carrot', true);
    const log = await logFood(db, {
      date: localDate('2026-12-21'),
      meal: 'lunch',
      food: old,
      grams: 60,
    });
    const meal = await saveMealTemplate(db, 'Salad', [{ foodId: 'food_carrot', grams: 60 }]);

    expect(await seedDatabase(db)).toBe('seeded');
    expect(await db.food.get('food_carrot')).toBeUndefined();
    const renamed = (await db.food.get('food_carrot_raw'))!;
    expect(renamed.name).toBe('Carrot, raw');
    expect(renamed.is_favourite).toBe(1);
    expect((await db.food_log.get(log.id))?.food_id).toBe('food_carrot_raw');
    expect((await db.food_log.get(log.id))?.name_snapshot).toBe('Carrot');
    const items = await db.meal_template_item.where('template_id').equals(meal.id).toArray();
    expect(items.map((i) => i.food_id)).toEqual(['food_carrot_raw']);
  });

  it('refuses a rename whose old name is still a food, or is claimed twice', () => {
    const fd = foodsJson as { foods: { name: string; was?: string[] }[] };
    const files = (foods: unknown[]) => ({
      exercises: exercisesJson,
      programs: programsJson,
      foods: { ...foodsJson, foods },
    });
    const withWas = (name: string, was: string[]) =>
      fd.foods.map((f) => (f.name === name ? { ...f, was } : f));
    expect(() => buildSeedRows(files(withWas('Carrot, raw', ['Rice, cooked'])))).toThrow(
      /still in the seed/,
    );
    const twice = withWas('Carrot, cooked', ['Carrot']);
    expect(() => buildSeedRows(files(twice))).toThrow(/renamed twice/);
  });

  it('never merges a custom food that happens to have an old id', async () => {
    const db = getDb();
    await seedDatabase(db);
    const mine = {
      ...(await db.food.get('food_carrot_raw'))!,
      id: 'food_carrot',
      is_seed: 0 as const,
    };
    await db.food.put(mine);
    await db.meta.delete('seed_version');
    await seedDatabase(db);
    expect(await db.food.get('food_carrot')).toMatchObject({ is_seed: 0 });
  });

  it('refuses broken seed data and writes nothing', async () => {
    const db = getDb();
    const broken = {
      ...programsJson,
      programs: [
        {
          ...programsJson.programs[0],
          days: [
            {
              id: 'x',
              name: 'X',
              exercises: [
                {
                  exercise_id: 'nope',
                  sets: 3,
                  rep_min: 8,
                  rep_max: 12,
                  target_rir: 2,
                  rest_sec: 60,
                  progression: 'double',
                },
              ],
            },
          ],
        },
      ],
    };
    await expect(
      seedDatabase(db, { exercises: exercisesJson, programs: broken, foods: foodsJson }),
    ).rejects.toThrow('unknown exercise nope');
    expect(await db.exercise.count()).toBe(0);
  });

  it('a reordered day keeps an "always use this" swap on the same exercise', async () => {
    const db = getDb();
    await seedDatabase(db);
    // Swap the flat DB bench (slot 2 of chest day 1) for the machine chest press.
    await db.program_exercise_override.put({
      program_exercise_id: 'split_chest_tri:2',
      exercise_id: 'machine_chest_press',
      created_at: 1,
    });
    // A new programs file moves the DB bench to the front of the day.
    const day = programsJson.programs[0]!.days.find((d) => d.id === 'split_chest_tri')!;
    const reordered = {
      ...programsJson,
      version: 99,
      programs: [
        {
          ...programsJson.programs[0]!,
          days: programsJson.programs[0]!.days.map((d) =>
            d.id === 'split_chest_tri'
              ? {
                  ...d,
                  exercises: [day.exercises![2]!, ...day.exercises!.filter((_, i) => i !== 2)],
                }
              : d,
          ),
        },
        ...programsJson.programs.slice(1),
      ],
    };
    await seedDatabase(db, { exercises: exercisesJson, programs: reordered, foods: foodsJson });
    expect(await db.program_exercise_override.toArray()).toEqual([
      {
        program_exercise_id: 'split_chest_tri:0',
        exercise_id: 'machine_chest_press',
        created_at: 1,
      },
    ]);
  });

  it('chest days run fly, incline, then flat press (dumbbells day 1, barbell day 2)', () => {
    const rows = buildSeedRows();
    const order = (day: string) =>
      rows.programExercises.filter((pe) => pe.program_day_id === day).map((pe) => pe.exercise_id);
    expect(order('split_chest_tri').slice(0, 3)).toEqual([
      'pec_deck',
      'incline_db_press',
      'db_bench_press',
    ]);
    expect(order('split_chest_tri_2').slice(0, 3)).toEqual([
      'pec_deck',
      'incline_bb_press',
      'bb_bench_press',
    ]);
  });
});

describe('program week patterns', () => {
  it('every program has a week pattern that names only its own days (or rest)', async () => {
    const programs = (await import('../../data/programs.json')).default as {
      programs: {
        id: string;
        days: { id: string }[];
        week_pattern?: { schedule: Record<string, string> }[];
      }[];
    };
    for (const p of programs.programs) {
      expect(p.week_pattern?.length, p.id).toBeGreaterThan(0);
      const own = new Set(p.days.map((x) => x.id));
      for (const entry of p.week_pattern ?? []) {
        for (const slot of Object.values(entry.schedule)) {
          for (const id of slot.split('|'))
            expect(id === 'rest' || own.has(id), `${p.id}: ${id}`).toBe(true);
        }
      }
    }
  });
});

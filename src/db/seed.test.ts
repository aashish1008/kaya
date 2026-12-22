import exercisesJson from '../../data/exercises.json';
import programsJson from '../../data/programs.json';
import foodsJson from '../../data/foods.json';
import { getMeta } from './repos/meta';
import { setFavourite } from './repos/food';
import { buildSeedRows, seedDatabase, seedFoodId } from './seed';
import { setupTestDb } from './testing';

const getDb = setupTestDb();

describe('seed data', () => {
  it('maps every seed file into valid rows with stable ids', () => {
    const rows = buildSeedRows();
    expect(rows.exercises).toHaveLength(70);
    expect(rows.exercises.every((e) => e.cues.split('\n').length === 3)).toBe(true);
    expect(rows.programs.map((p) => p.id)).toEqual([
      'beginner_alt',
      'intermediate_ul',
      'advanced_ppl',
    ]);
    expect(rows.foods).toHaveLength(32);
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

  it('seeds on first launch, then is a no-op', async () => {
    const db = getDb();
    expect(await seedDatabase(db)).toBe('seeded');
    expect(await db.exercise.count()).toBe(70);
    expect(await db.food.count()).toBe(32);
    expect(await db.program_day.where('program_id').equals('beginner_alt').count()).toBe(10);
    expect(await getMeta(db, 'seed_version')).toBe('exercises@3+programs@1+foods@1');
    expect(await seedDatabase(db)).toBe('up_to_date');
    expect(await db.food.count()).toBe(32);
  });

  it('re-seeds when a data file changes, keeping favourites and custom rows', async () => {
    const db = getDb();
    await seedDatabase(db);
    await setFavourite(db, 'food_dosa_plain', true);
    await db.exercise.put({ ...(await db.exercise.get('plank'))!, id: 'my_custom', is_custom: 1 });

    const bumped = { ...foodsJson, version: 2 };
    expect(
      await seedDatabase(db, { exercises: exercisesJson, programs: programsJson, foods: bumped }),
    ).toBe('seeded');
    expect((await db.food.get('food_dosa_plain'))?.is_favourite).toBe(1);
    expect(await db.exercise.get('my_custom')).toBeTruthy();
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
});

import { localDate as d } from '../domain/localDate';
import { fixedClock, setClock } from '../lib/clock';
import {
  copyMeal,
  foodLogFor,
  logFood,
  logFoods,
  mealTemplatesWithItems,
  quickAdd,
  recentFoods,
  saveMealFromLog,
  undoLogs,
  deleteFoodLog,
} from './repos/food';
import { seedDatabase, seedFoodId } from './seed';
import { setupTestDb } from './testing';

const getDb = setupTestDb();
const YESTERDAY = d('2026-12-20');
const TODAY = d('2026-12-21');

let minute = 0;
/** Each log a minute later, as in real use (the test clock is otherwise fixed). */
const tick = () => {
  minute += 1;
  setClock(fixedClock(`2026-12-21T07:${String(minute).padStart(2, '0')}`, 'Asia/Kolkata'));
};

const food = async (name: string) => {
  const f = await getDb().food.get(seedFoodId(name));
  if (!f) throw new Error(name);
  return f;
};

beforeEach(async () => {
  minute = 0;
  setClock(fixedClock('2026-12-21T07:00', 'Asia/Kolkata'));
  await seedDatabase(getDb());
});

describe('food log helpers', () => {
  it('recent foods: most recent first, each once, without quick-adds or deleted rows', async () => {
    const db = getDb();
    await logFood(db, {
      date: YESTERDAY,
      meal: 'lunch',
      food: await food('Rice, cooked'),
      grams: 150,
    });
    setClock(fixedClock('2026-12-21T09:00', 'Asia/Kolkata'));
    await logFood(db, { date: TODAY, meal: 'breakfast', food: await food('Oats'), grams: 40 });
    setClock(fixedClock('2026-12-21T10:00', 'Asia/Kolkata'));
    await logFood(db, { date: TODAY, meal: 'snack', food: await food('Rice, cooked'), grams: 100 });
    const gone = await logFood(db, {
      date: TODAY,
      meal: 'snack',
      food: await food('Ghee'),
      grams: 5,
    });
    await deleteFoodLog(db, gone.id);
    await quickAdd(db, {
      date: TODAY,
      meal: 'snack',
      name: 'Tea',
      kcal: 60,
      protein_g: 2,
      carbs_g: 8,
      fat_g: 2,
      fibre_g: 0,
    });

    const recent = await recentFoods(db);
    expect(recent.map((r) => r.food.name)).toEqual(['Rice, cooked', 'Oats']);
    expect(recent[0]?.grams).toBe(100); // the last amount used
  });

  it("copies yesterday's meal to today in one go, skipping deleted rows", async () => {
    const db = getDb();
    tick();
    await logFood(db, { date: YESTERDAY, meal: 'breakfast', food: await food('Oats'), grams: 40 });
    tick();
    await logFood(db, {
      date: YESTERDAY,
      meal: 'breakfast',
      food: await food('Milk, toned'),
      grams: 200,
    });
    tick();
    const gone = await logFood(db, {
      date: YESTERDAY,
      meal: 'breakfast',
      food: await food('Banana'),
      grams: 118,
    });
    await deleteFoodLog(db, gone.id);
    tick();
    await logFood(db, {
      date: YESTERDAY,
      meal: 'lunch',
      food: await food('Rice, cooked'),
      grams: 150,
    });

    const copied = await copyMeal(db, YESTERDAY, TODAY, 'breakfast');
    expect(copied.map((r) => r.name_snapshot)).toEqual(['Oats', 'Milk, toned']);
    const today = await foodLogFor(db, TODAY);
    expect(today.map((r) => [r.meal, r.grams])).toEqual([
      ['breakfast', 40],
      ['breakfast', 200],
    ]);
    expect(await copyMeal(db, YESTERDAY, TODAY, 'snack')).toEqual([]);
  });

  it('undo removes every row an action added', async () => {
    const db = getDb();
    await logFood(db, {
      date: YESTERDAY,
      meal: 'dinner',
      food: await food('Rice, cooked'),
      grams: 150,
    });
    const copied = await copyMeal(db, YESTERDAY, TODAY, 'dinner');
    await undoLogs(
      db,
      copied.map((r) => r.id),
    );
    expect(await foodLogFor(db, TODAY)).toEqual([]);
  });

  it('saves a logged meal as a saved meal (foods only, not quick-adds) and lists it with totals', async () => {
    const db = getDb();
    tick();
    await logFood(db, {
      date: TODAY,
      meal: 'dinner',
      food: await food('Chicken breast'),
      grams: 150,
    });
    tick();
    await logFood(db, {
      date: TODAY,
      meal: 'dinner',
      food: await food('Rice, cooked'),
      grams: 150,
    });
    tick();
    await quickAdd(db, {
      date: TODAY,
      meal: 'dinner',
      name: 'Salad',
      kcal: 40,
      protein_g: 1,
      carbs_g: 8,
      fat_g: 0,
      fibre_g: 2,
    });

    await saveMealFromLog(db, 'Chicken dinner', TODAY, 'dinner');
    const [meal] = await mealTemplatesWithItems(db);
    expect(meal?.template.name).toBe('Chicken dinner');
    expect(meal?.items.map((i) => [i.food.name, i.grams])).toEqual([
      ['Chicken breast', 150],
      ['Rice, cooked', 150],
    ]);
    expect(meal?.totals.kcal).toBe(Math.round(165 * 1.5) + Math.round(130 * 1.5));
  });

  it('saving a meal with no foods logged throws', async () => {
    await expect(saveMealFromLog(getDb(), 'Empty', TODAY, 'lunch')).rejects.toThrow();
  });
});

describe('plate: several foods in one save', () => {
  it('logs every item to one meal, with a dish name when given, and Undo hides them all', async () => {
    const db = getDb();
    await seedDatabase(db);
    const rows = await logFoods(db, {
      date: TODAY,
      meal: 'lunch',
      items: [
        { food: await food('Banana'), grams: 118 },
        {
          food: await food('Carrot, cooked'),
          grams: 150,
          nameSnapshot: 'Carrot fry · Carrot, cooked',
        },
        { food: await food('Cooking oil'), grams: 11.3, nameSnapshot: 'Carrot fry · Cooking oil' },
      ],
    });
    expect(rows.map((r) => r.name_snapshot)).toEqual([
      'Banana',
      'Carrot fry · Carrot, cooked',
      'Carrot fry · Cooking oil',
    ]);
    expect((await foodLogFor(db, TODAY)).filter((r) => r.meal === 'lunch')).toHaveLength(3);
    await undoLogs(
      db,
      rows.map((r) => r.id),
    );
    expect(await foodLogFor(db, TODAY)).toHaveLength(0);
  });

  it('writes nothing when one item is invalid', async () => {
    const db = getDb();
    await seedDatabase(db);
    await expect(
      logFoods(db, {
        date: TODAY,
        meal: 'lunch',
        items: [
          { food: await food('Banana'), grams: 118 },
          { food: await food('Apple'), grams: 0 },
        ],
      }),
    ).rejects.toThrow();
    expect(await foodLogFor(db, TODAY)).toHaveLength(0);
  });
});

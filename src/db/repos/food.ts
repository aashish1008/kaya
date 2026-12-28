import { nowMs, timeZone } from '../../lib/clock';
import type { LocalDate } from '../../domain/localDate';
import { sumNutrients } from '../../domain/nutrition';
import { newId, type KayaDB } from '../db';
import {
  validate,
  type Food,
  type FoodLog,
  type MealTemplate,
  type MealTemplateItem,
} from '../schema';
import { alive, putRow, softDelete } from './base';

export type Nutrients = Pick<FoodLog, 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'fibre_g'>;

/** Macros for `grams` of a food (per 100 g or per serving basis). */
export function nutrientsFor(food: Food, grams: number): Nutrients {
  const factor = food.basis === 'per100g' ? grams / 100 : grams / (food.serving_g ?? 100);
  const r1 = (n: number) => Math.round(n * factor * 10) / 10;
  return {
    kcal: Math.round(food.kcal * factor),
    protein_g: r1(food.protein_g),
    carbs_g: r1(food.carbs_g),
    fat_g: r1(food.fat_g),
    fibre_g: r1(food.fibre_g ?? 0),
  };
}

/** Log a food. Macros are snapshotted so later food edits never rewrite history. */
const logRow = (
  date: LocalDate,
  meal: string,
  item: { food: Food; grams: number; nameSnapshot?: string | undefined },
) => ({
  id: newId(),
  date,
  meal,
  food_id: item.food.id,
  name_snapshot: item.nameSnapshot ?? item.food.name,
  grams: item.grams,
  ...nutrientsFor(item.food, item.grams),
  logged_at: nowMs(),
  tz: timeZone(),
  deleted_at: null,
});

export async function logFood(
  db: KayaDB,
  input: { date: LocalDate; meal: string; food: Food; grams: number },
): Promise<FoodLog> {
  return putRow(db, 'food_log', logRow(input.date, input.meal, input));
}

/** Plate (v1.2.0): several foods to one meal in one transaction, so all are saved or none. */
export async function logFoods(
  db: KayaDB,
  input: {
    date: LocalDate;
    meal: string;
    items: readonly { food: Food; grams: number; nameSnapshot?: string }[];
  },
): Promise<FoodLog[]> {
  const rows = input.items.map((i) => validate('food_log', logRow(input.date, input.meal, i)));
  await db.transaction('rw', db.food_log, () => db.food_log.bulkPut(rows));
  return rows;
}

/** Quick-add: kcal and macros only, no food row. */
export async function quickAdd(
  db: KayaDB,
  input: { date: LocalDate; meal: string; name: string; grams?: number } & Nutrients,
): Promise<FoodLog> {
  const { date, meal, name, grams, ...nutrients } = input;
  return putRow(db, 'food_log', {
    id: newId(),
    date,
    meal,
    food_id: null,
    name_snapshot: name,
    grams: grams ?? 1,
    ...nutrients,
    logged_at: nowMs(),
    tz: timeZone(),
    deleted_at: null,
  });
}

export function deleteFoodLog(db: KayaDB, id: string) {
  return softDelete(db, 'food_log', id);
}

export async function foodLogFor(db: KayaDB, date: LocalDate): Promise<FoodLog[]> {
  const rows = await db.food_log.where('date').equals(date).toArray();
  return rows.filter(alive).sort((a, b) => a.logged_at - b.logged_at);
}

export async function foodLogBetween(
  db: KayaDB,
  from: LocalDate,
  to: LocalDate,
): Promise<FoodLog[]> {
  const rows = await db.food_log.where('date').between(from, to, true, true).toArray();
  return rows.filter(alive);
}

/** Create or edit a custom food (source USER, unverified). */
export async function saveCustomFood(
  db: KayaDB,
  input: Omit<
    Food,
    'id' | 'source' | 'verified' | 'is_seed' | 'is_favourite' | 'check_note' | 'units'
  > & {
    id?: string;
    units?: Food['units'];
  },
): Promise<Food> {
  const existing = input.id ? await db.food.get(input.id) : undefined;
  return putRow(db, 'food', {
    ...input,
    id: input.id ?? newId(),
    source: 'USER',
    verified: 0,
    is_seed: 0,
    is_favourite: existing?.is_favourite ?? 0,
    check_note: null,
    units: input.units ?? existing?.units ?? [],
  });
}

export async function setFavourite(db: KayaDB, foodId: string, favourite: boolean): Promise<void> {
  await db.food.update(foodId, { is_favourite: favourite ? 1 : 0 });
}

export async function favouriteFoods(db: KayaDB): Promise<Food[]> {
  return db.food.where('is_favourite').equals(1).sortBy('name');
}

export async function allFoods(db: KayaDB): Promise<Food[]> {
  return db.food.orderBy('name').toArray();
}

// ---- Saved meals ------------------------------------------------------------------------

export async function saveMealTemplate(
  db: KayaDB,
  name: string,
  items: { foodId: string; grams: number }[],
): Promise<MealTemplate> {
  const template = validate('meal_template', { id: newId(), name });
  const rows: MealTemplateItem[] = items.map((i, position) =>
    validate('meal_template_item', {
      id: newId(),
      template_id: template.id,
      food_id: i.foodId,
      grams: i.grams,
      position,
    }),
  );
  await db.transaction('rw', db.meal_template, db.meal_template_item, async () => {
    await db.meal_template.put(template);
    await db.meal_template_item.bulkPut(rows);
  });
  return template;
}

/** Log every item of a saved meal in one transaction. */
export async function logMealTemplate(
  db: KayaDB,
  templateId: string,
  date: LocalDate,
  meal: string,
): Promise<FoodLog[]> {
  return db.transaction('rw', db.meal_template_item, db.food, db.food_log, async () => {
    const items = (
      await db.meal_template_item.where('template_id').equals(templateId).toArray()
    ).sort((a, b) => a.position - b.position);
    const foods = await db.food.bulkGet(items.map((i) => i.food_id));
    const now = nowMs();
    const zone = timeZone();
    const logs = items.flatMap((item, i) => {
      const food = foods[i];
      if (!food) return [];
      return [
        validate('food_log', {
          id: newId(),
          date,
          meal,
          food_id: food.id,
          name_snapshot: food.name,
          grams: item.grams,
          ...nutrientsFor(food, item.grams),
          logged_at: now + i, // keeps the saved order
          tz: zone,
          deleted_at: null,
        }),
      ];
    });
    await db.food_log.bulkPut(logs);
    return logs;
  });
}

// ---- v0.6.0: recents, copy, undo, saved meals from the log --------------------------------

/** Foods logged most recently, each once, with the last amount used (quick-adds excluded). */
export async function recentFoods(
  db: KayaDB,
  limit = 20,
): Promise<{ food: Food; grams: number; meal: string }[]> {
  // Newest days through the date index, then newest entries first within them.
  const rows = (await db.food_log.orderBy('date').reverse().limit(600).toArray())
    .filter((r) => alive(r) && r.food_id)
    .sort((a, b) => b.logged_at - a.logged_at);
  const seen = new Map<string, FoodLog>();
  for (const r of rows) {
    if (r.food_id && !seen.has(r.food_id)) seen.set(r.food_id, r);
    if (seen.size >= limit) break;
  }
  const last = [...seen.values()];
  const foods = await db.food.bulkGet(last.map((r) => r.food_id as string));
  return last.flatMap((r, i) => {
    const f = foods[i];
    return f ? [{ food: f, grams: r.grams, meal: r.meal }] : [];
  });
}

/** Copy one meal from a day to another (e.g. yesterday's breakfast), in one transaction. */
export async function copyMeal(
  db: KayaDB,
  from: LocalDate,
  to: LocalDate,
  meal: string,
): Promise<FoodLog[]> {
  return db.transaction('rw', db.food_log, async () => {
    const src = (await foodLogFor(db, from)).filter((r) => r.meal === meal);
    const now = nowMs();
    const zone = timeZone();
    const rows = src.map((r, i) =>
      validate('food_log', {
        ...r,
        id: newId(),
        date: to,
        logged_at: now + i, // keeps the original order
        tz: zone,
        deleted_at: null,
      }),
    );
    await db.food_log.bulkPut(rows);
    return rows;
  });
}

/** Undo an add: remove every row it created, in one transaction. */
export async function undoLogs(db: KayaDB, ids: readonly string[]): Promise<void> {
  const at = nowMs();
  await db.transaction('rw', db.food_log, async () => {
    for (const id of ids) await db.food_log.update(id, { deleted_at: at });
  });
}

/** "Save as meal": the foods logged in one meal of a day (quick-adds have no food to save). */
export async function saveMealFromLog(
  db: KayaDB,
  name: string,
  date: LocalDate,
  meal: string,
): Promise<MealTemplate> {
  const items = (await foodLogFor(db, date)).filter((r) => r.meal === meal && r.food_id);
  if (!items.length) throw new Error('No foods in this meal to save');
  return saveMealTemplate(
    db,
    name,
    items.map((r) => ({ foodId: r.food_id as string, grams: r.grams })),
  );
}

export type SavedMeal = {
  template: MealTemplate;
  items: { food: Food; grams: number }[];
  totals: Nutrients;
};

/** Saved meals with their foods and totals (at today's food values), by name. */
export async function mealTemplatesWithItems(db: KayaDB): Promise<SavedMeal[]> {
  const templates = (await db.meal_template.toArray()).sort((a, b) => a.name.localeCompare(b.name));
  const all = await db.meal_template_item.toArray();
  const foods = new Map(
    (await db.food.bulkGet([...new Set(all.map((i) => i.food_id))]))
      .filter((f): f is Food => Boolean(f))
      .map((f) => [f.id, f]),
  );
  return templates.map((template) => {
    const items = all
      .filter((i) => i.template_id === template.id)
      .sort((a, b) => a.position - b.position)
      .flatMap((i) => {
        const food = foods.get(i.food_id);
        return food ? [{ food, grams: i.grams }] : [];
      });
    const parts = items.map((i) => nutrientsFor(i.food, i.grams));
    return { template, items, totals: sumNutrients(parts) };
  });
}

export async function deleteMealTemplate(db: KayaDB, id: string): Promise<void> {
  await db.transaction('rw', db.meal_template, db.meal_template_item, async () => {
    await db.meal_template_item.where('template_id').equals(id).delete();
    await db.meal_template.delete(id);
  });
}

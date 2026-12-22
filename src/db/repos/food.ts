import { nowMs, timeZone } from '../../lib/clock';
import type { LocalDate } from '../../domain/localDate';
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
export async function logFood(
  db: KayaDB,
  input: { date: LocalDate; meal: string; food: Food; grams: number },
): Promise<FoodLog> {
  return putRow(db, 'food_log', {
    id: newId(),
    date: input.date,
    meal: input.meal,
    food_id: input.food.id,
    name_snapshot: input.food.name,
    grams: input.grams,
    ...nutrientsFor(input.food, input.grams),
    logged_at: nowMs(),
    tz: timeZone(),
    deleted_at: null,
  });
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
  const rows: MealTemplateItem[] = items.map((i) =>
    validate('meal_template_item', {
      id: newId(),
      template_id: template.id,
      food_id: i.foodId,
      grams: i.grams,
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
    const items = await db.meal_template_item.where('template_id').equals(templateId).toArray();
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
          logged_at: now,
          tz: zone,
          deleted_at: null,
        }),
      ];
    });
    await db.food_log.bulkPut(logs);
    return logs;
  });
}

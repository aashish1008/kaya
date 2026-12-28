import { nutrientsFor } from '../../db/repos/food';
import { LIMITS, type Food } from '../../db/schema';
import { GRAMS, gramsFor, unitsFor } from '../../domain/portions';
import type { PlateItem } from '../../stores/plateStore';

export const unitOf = (food: Food, name: string) =>
  unitsFor(food).find((u) => u.name === name) ?? GRAMS;

/** Grams and nutrients of one plate item (null when its food is gone). */
export function plateLine(item: PlateItem, foods: ReadonlyMap<string, Food>) {
  const food = foods.get(item.foodId);
  if (!food) return null;
  const unit = unitOf(food, item.unitName);
  const grams = gramsFor(unit, item.qty);
  return { food, unit, grams, n: nutrientsFor(food, grams) };
}

export const itemsText = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;

/** The unit a food goes on the plate in: its usual serving, else its first unit, else 100 g. */
export function plateUnit(food: Food): { unitName: string; qty: number } {
  const units = unitsFor(food).filter((u) => u !== GRAMS);
  const unit = units.find((u) => u.name === food.serving_name) ?? units[0];
  return unit ? { unitName: unit.name, qty: 1 } : { unitName: GRAMS.name, qty: 100 };
}

/** Why an amount can't be logged (same limits as Portion and the schema), or null. */
export function amountProblem(grams: number, kcal: number): string | null {
  if (!(grams >= LIMITS.foodGrams[0])) return `Enter at least ${LIMITS.foodGrams[0]} g.`;
  if (kcal > LIMITS.logKcal[1]) return "That's too much for one entry. Log it in smaller parts.";
  if (grams > LIMITS.foodGrams[1]) return `Up to ${LIMITS.foodGrams[1]} g at a time.`;
  return null;
}

/** "1 medium" → "medium", "1 tsp" → "tsp": the count is already in the amount field. */
export const unitShort = (name: string) => name.replace(/^1\s+/, '');

/** Amount in `to` for about the same grams as `qty` of `from` (½-unit steps, at least ½). */
export function convertQty(fromG: number, qty: number, toG: number): number {
  const grams = fromG * qty;
  if (toG === 1) return Math.round(grams);
  return Math.max(0.5, Math.round((grams / toG) * 2) / 2);
}

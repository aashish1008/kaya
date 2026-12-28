import { nutrientsFor } from '../../db/repos/food';
import type { Food } from '../../db/schema';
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

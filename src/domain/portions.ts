/** A household serving unit: name and grams per one (grams itself is 1 g). */
export type Unit = { name: string; g: number };

export type HasUnits = {
  basis: 'per100g' | 'perServing';
  serving_name: string | null;
  serving_g: number | null;
  units: readonly Unit[];
};

export const GRAMS: Unit = { name: 'grams', g: 1 };

/** Units offered for a food: grams first, then its own units, then its serving if not listed. */
export function unitsFor(food: HasUnits): Unit[] {
  const list: Unit[] = [GRAMS, ...food.units.filter((u) => u.g > 0)];
  if (food.serving_name && food.serving_g && !list.some((u) => u.name === food.serving_name)) {
    list.push({ name: food.serving_name, g: food.serving_g });
  }
  return list;
}

/** Grams for `qty` of a unit, to 0.1 g. */
export function gramsFor(unit: Unit, qty: number): number {
  return Math.round(unit.g * qty * 10) / 10;
}

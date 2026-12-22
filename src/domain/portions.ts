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
  const listed = (name: string, g: number) => list.some((u) => u.name === name || u.g === g);
  if (food.serving_name && food.serving_g && !listed(food.serving_name, food.serving_g)) {
    list.push({ name: food.serving_name, g: food.serving_g });
  }
  return list;
}

/** Grams for `qty` of a unit, to 0.1 g. */
export function gramsFor(unit: Unit, qty: number): number {
  return Math.round(unit.g * qty * 10) / 10;
}

type Stateful = { id: string; name: string; state: 'raw' | 'cooked' | 'na' };

const baseName = (name: string) =>
  name
    .toLowerCase()
    .replace(/\s*\((raw|cooked|dry)\)\s*$/, '')
    .replace(/,\s*(raw|cooked|dry)$/, '')
    .trim();

/** The same food in the other state (raw ↔ cooked), for the raw/cooked toggle; null if none. */
export function rawCookedPartner<T extends Stateful>(food: T, foods: readonly T[]): T | null {
  if (food.state === 'na') return null;
  const want = food.state === 'raw' ? 'cooked' : 'raw';
  const base = baseName(food.name);
  return (
    foods.find((f) => f.id !== food.id && f.state === want && baseName(f.name) === base) ?? null
  );
}

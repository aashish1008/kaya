/**
 * Home-cooked vegetables (§18, v1.2.0): turn "carrot and beans curry, 1 katori, 2 tsp oil"
 * into real foods (cooked vegetables, tomato, onion, oil) so the numbers stay honest.
 */
export type CookMethod = 'raw' | 'boiled' | 'fry' | 'curry';

export const KATORI_G = 150;
/** Grams in 1 tsp of oil (the Cooking oil unit). */
export const TSP_OIL_G = 4.5;
export const OIL_CHOICES_TSP = [0.5, 1, 1.5, 2, 2.5, 3] as const;
/**
 * Median fat of the 14 vegetable-only INDB dishes in foods.json ≈ 6.8 g/100 g → ≈ 10 g per
 * katori ≈ 2.3 tsp, rounded to the nearest ½ tsp and confirmed by the user (28/12/2026).
 */
export const DEFAULT_OIL_TSP = 2.5;
/** Curry share of the dish weight, simplified from the Bhindi masala recipe (okra 55, tomato 25, onion 12). */
const CURRY = { veg: 0.6, tomato: 0.25, onion: 0.15 };

export type PartRef = { role: 'veg' | 'tomato' | 'onion' | 'oil'; veg?: string; grams: number };

const g1 = (n: number) => Math.round(n);
const g01 = (n: number) => Math.round(n * 10) / 10;

/** The foods in `grams` of a dish made from `vegNames` by `method`, with `oilTsp` per katori. */
export function cookingParts(
  vegNames: readonly string[],
  method: CookMethod,
  grams: number,
  oilTsp: number,
): PartRef[] {
  const n = vegNames.length;
  if (!n || grams <= 0) return [];
  const tomato = method === 'curry' ? g1(CURRY.tomato * grams) : 0;
  const onion = method === 'curry' ? g1(CURRY.onion * grams) : 0;
  // Vegetables take the rest, so the parts always add up to the dish weight (the last absorbs
  // rounding); oil is on top.
  const vegTotal = g1(grams) - tomato - onion;
  const each = g1(vegTotal / n);
  const parts: PartRef[] = vegNames.map((veg, i) => ({
    role: 'veg',
    veg,
    grams: i === n - 1 ? vegTotal - each * (n - 1) : each,
  }));
  if (method === 'curry') {
    parts.push({ role: 'tomato', grams: tomato });
    parts.push({ role: 'onion', grams: onion });
  }
  if (method === 'fry' || method === 'curry') {
    parts.push({ role: 'oil', grams: g01((oilTsp * TSP_OIL_G * grams) / KATORI_G) });
  }
  return parts;
}

/** "Carrot fry", "Carrot, beans curry", "Cucumber, carrot salad", "Boiled spinach". */
export function dishName(vegNames: readonly string[], method: CookMethod): string {
  const list = vegNames.map((v, i) => (i === 0 ? v : v.toLowerCase())).join(', ');
  if (method === 'boiled') return `Boiled ${list.toLowerCase()}`;
  return `${list} ${method === 'raw' ? 'salad' : method}`;
}

/** Logged name of a part: "Carrot fry · Carrot, cooked", at most `max` characters. */
export function partSnapshot(dish: string, foodName: string, max = 120): string {
  const tail = ` · ${foodName}`.slice(0, max - 1);
  const full = `${dish}${tail}`;
  if (full.length <= max) return full;
  return `${dish.slice(0, Math.max(0, max - tail.length - 1))}…${tail}`;
}

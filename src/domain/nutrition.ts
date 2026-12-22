import { ATWATER_TOLERANCE, KCAL_PER_G, MEAL_PROTEIN_MIN_G, STANDARD_MEALS } from './constants';

export type Nutrients = {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
};

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Totals of logged rows: kcal to the whole number, grams to 0.1 g. */
export function sumNutrients(rows: readonly Partial<Nutrients>[]): Nutrients {
  const t = rows.reduce<Nutrients>(
    (a, r) => ({
      kcal: a.kcal + (r.kcal ?? 0),
      protein_g: a.protein_g + (r.protein_g ?? 0),
      carbs_g: a.carbs_g + (r.carbs_g ?? 0),
      fat_g: a.fat_g + (r.fat_g ?? 0),
      fibre_g: a.fibre_g + (r.fibre_g ?? 0),
    }),
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fibre_g: 0 },
  );
  return {
    kcal: Math.round(t.kcal),
    protein_g: r1(t.protein_g),
    carbs_g: r1(t.carbs_g),
    fat_g: r1(t.fat_g),
    fibre_g: r1(t.fibre_g),
  };
}

export type MealGroup<T> = { meal: string; items: T[]; totals: Nutrients };

/** The day's meals: the four standard meals always (in order), then custom ones by first entry. */
export function mealsOfDay<T extends { meal: string } & Partial<Nutrients>>(
  rows: readonly T[],
): MealGroup<T>[] {
  const order: string[] = [...STANDARD_MEALS];
  for (const r of rows) if (!order.includes(r.meal)) order.push(r.meal);
  return order.map((meal) => {
    const items = rows.filter((r) => r.meal === meal);
    return { meal, items, totals: sumNutrients(items) };
  });
}

/** §3: flag a logged meal under 20 g protein (an empty meal is not flagged). */
export function isLowProteinMeal(t: Pick<Nutrients, 'kcal' | 'protein_g'>): boolean {
  return t.kcal > 0 && t.protein_g < MEAL_PROTEIN_MIN_G;
}

/** Protein density: grams of protein per 100 kcal (null without calories). */
export function proteinPer100Kcal(f: { kcal: number; protein_g: number }): number | null {
  return f.kcal > 0 ? r1((f.protein_g / f.kcal) * 100) : null;
}

/** §18: kcal from 4P + 4C + 9F, and whether the entered kcal is within 12 % of it. */
export function atwaterCheck(f: {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}): { computed: number; ok: boolean } {
  const computed = Math.round(
    KCAL_PER_G.protein * f.protein_g + KCAL_PER_G.carbs * f.carbs_g + KCAL_PER_G.fat * f.fat_g,
  );
  if (f.kcal === 0) return { computed, ok: computed === 0 };
  return { computed, ok: Math.abs(computed - f.kcal) <= ATWATER_TOLERANCE * f.kcal };
}

/** The meal Add food starts on, by the local hour (it can always be changed). */
export function mealForHour(hour: number): (typeof STANDARD_MEALS)[number] {
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour < 19) return 'snack';
  return 'dinner';
}

import {
  atwaterCheck,
  isLowProteinMeal,
  mealForHour,
  mealsOfDay,
  proteinPer100Kcal,
  sumNutrients,
} from './nutrition';

const row = (meal: string, kcal: number, protein_g: number) => ({
  meal,
  kcal,
  protein_g,
  carbs_g: 10,
  fat_g: 5,
  fibre_g: 1,
});

describe('nutrition', () => {
  it('sums nutrients and rounds grams to one decimal', () => {
    expect(sumNutrients([row('lunch', 100, 10.04), row('lunch', 50, 2.03)])).toEqual({
      kcal: 150,
      protein_g: 12.1,
      carbs_g: 20,
      fat_g: 10,
      fibre_g: 2,
    });
    expect(sumNutrients([])).toEqual({ kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fibre_g: 0 });
  });

  it('groups by meal: the four standard meals in order, then custom meals by first entry', () => {
    const meals = mealsOfDay([
      row('dinner', 300, 19),
      row('Pre-bed', 100, 20),
      row('breakfast', 420, 32),
    ]);
    expect(meals.map((m) => m.meal)).toEqual(['breakfast', 'lunch', 'snack', 'dinner', 'Pre-bed']);
    expect(meals[0]?.totals.kcal).toBe(420);
    expect(meals[1]?.items).toEqual([]);
  });

  it('flags a logged meal under 20 g protein, never an empty one', () => {
    expect(isLowProteinMeal({ kcal: 210, protein_g: 18 })).toBe(true);
    expect(isLowProteinMeal({ kcal: 420, protein_g: 20 })).toBe(false);
    expect(isLowProteinMeal({ kcal: 0, protein_g: 0 })).toBe(false);
  });

  it('protein per 100 kcal: paneer about 6, chicken breast about 19', () => {
    expect(proteinPer100Kcal({ kcal: 305, protein_g: 18.9 })).toBeCloseTo(6.2, 1);
    expect(proteinPer100Kcal({ kcal: 165, protein_g: 31 })).toBeCloseTo(18.8, 1);
    expect(proteinPer100Kcal({ kcal: 0, protein_g: 0 })).toBeNull();
  });

  it('Atwater check: 4P + 4C + 9F within 12% of kcal', () => {
    // Mockup: 9 P, 28 C, 7 F → 211 vs 210 kcal ✓
    expect(atwaterCheck({ kcal: 210, protein_g: 9, carbs_g: 28, fat_g: 7 })).toEqual({
      computed: 211,
      ok: true,
    });
    // Moong sprouts in the seed: 4P+4C+9F=37 vs kcal 30 (23 % off)
    expect(atwaterCheck({ kcal: 30, protein_g: 3, carbs_g: 5.9, fat_g: 0.2 }).ok).toBe(false);
    expect(atwaterCheck({ kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }).ok).toBe(true);
  });

  it('suggests the meal by the hour: breakfast before 11, lunch before 16, snack before 19', () => {
    expect([6, 10, 11, 15, 16, 18, 19, 23].map(mealForHour)).toEqual([
      'breakfast',
      'breakfast',
      'lunch',
      'lunch',
      'snack',
      'snack',
      'dinner',
      'dinner',
    ]);
  });
});

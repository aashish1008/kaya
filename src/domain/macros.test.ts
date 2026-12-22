import {
  adjustMacros,
  applyFloors,
  calorieTarget,
  deficitPct,
  isLowProteinMeal,
  kcalFromMacros,
  macroTargets,
} from './macros';

describe('calorie target (§2 + floors)', () => {
  it('picks the deficit share from estimated body fat', () => {
    expect(deficitPct(null)).toBe(0.18);
    expect(deficitPct(30)).toBe(0.2);
    expect(deficitPct(12)).toBe(0.15);
    expect(deficitPct(22)).toBe(0.18);
  });

  it('worked example: TDEE 2,405 at ~22 % BF → 1,970 kcal', () => {
    expect(calorieTarget({ tdee: 2405, bmr: 1749, estBfPct: 22 })).toEqual({
      kcal: 1970,
      deficit: 435,
      floor: null,
    });
  });

  it('caps the deficit at 500 kcal, even after rounding', () => {
    expect(calorieTarget({ tdee: 3000, bmr: 1900, estBfPct: 30 })).toEqual({
      kcal: 2500,
      deficit: 500,
      floor: null,
    });
    for (let tdee = 2400; tdee <= 3200; tdee += 1) {
      expect(calorieTarget({ tdee, bmr: 1800, estBfPct: 30 }).deficit).toBeLessThanOrEqual(500);
    }
  });

  it('never goes below 1,500 kcal', () => {
    expect(calorieTarget({ tdee: 1800, bmr: 1400, estBfPct: 22 })).toEqual({
      kcal: 1500,
      deficit: 300,
      floor: 'minimum',
    });
  });

  it('an edited target more than 500 below TDEE is raised, and says why', () => {
    expect(applyFloors(1400, 2405, 1749)).toEqual({
      kcal: 1910,
      deficit: 495,
      floor: 'max_deficit',
    });
    // Any raise by the cap is reported, however small.
    expect(applyFloors(1900, 2405, 1749).floor).toBe('max_deficit');
    // Plain rounding of a capped deficit is not reported as a raise.
    expect(calorieTarget({ tdee: 2504, bmr: 1800, estBfPct: 30 }).floor).toBeNull();
  });

  it('never goes below BMR', () => {
    expect(calorieTarget({ tdee: 2000, bmr: 1745, estBfPct: 30 })).toEqual({
      kcal: 1750,
      deficit: 250,
      floor: 'bmr',
    });
  });
});

describe('macros (§3)', () => {
  it('worked example: 2,000 kcal, 80 kg → P 160, F 55, C 215', () => {
    expect(macroTargets({ kcal: 2000, weightKg: 80, heightCm: 175 })).toEqual({
      proteinG: 160,
      fatG: 55,
      carbsG: 215,
      fibreG: 30,
    });
  });

  it('uses goal weight for protein when BMI ≥ 30, and keeps the fat floor', () => {
    expect(macroTargets({ kcal: 1500, weightKg: 100, heightCm: 180, goalWeightKg: 85 })).toEqual({
      proteinG: 170,
      fatG: 60,
      carbsG: 70,
      fibreG: 30,
    });
    expect(macroTargets({ kcal: 1500, weightKg: 100, heightCm: 180 }).proteinG).toBe(200);
  });

  it('never returns negative carbs', () => {
    expect(macroTargets({ kcal: 1000, weightKg: 120, heightCm: 180 }).carbsG).toBe(0);
  });

  it('−150 kcal comes from carbs and fat, protein unchanged, fat ≥ 0.6 g/kg', () => {
    const start = macroTargets({ kcal: 2000, weightKg: 80, heightCm: 175 });
    const less = adjustMacros(start, -150, 80);
    expect(less).toEqual({ proteinG: 160, fatG: 50, carbsG: 190, fibreG: 30 });
    expect(kcalFromMacros(less)).toBe(1850);
    const lower = adjustMacros(less, -150, 80);
    expect(lower.fatG).toBe(50); // floor round5(0.6 × 80) = 50
    expect(lower.proteinG).toBe(160);
  });

  it('+150 kcal is split the same way', () => {
    const start = macroTargets({ kcal: 2000, weightKg: 80, heightCm: 175 });
    const more = adjustMacros(start, 150, 80);
    expect(more.proteinG).toBe(160);
    expect(Math.abs(kcalFromMacros(more) - 2150)).toBeLessThanOrEqual(10);
  });

  it('flags meals under 20 g protein', () => {
    expect(isLowProteinMeal(19.9)).toBe(true);
    expect(isLowProteinMeal(20)).toBe(false);
  });
});

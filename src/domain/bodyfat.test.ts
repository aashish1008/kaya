import {
  asianBmiCategory,
  bmi,
  BODY_FAT_LABEL,
  bodyFatNavyMale,
  isWaistAlert,
  isWaistToHeightHealthy,
  waistToHeight,
} from './bodyfat';

describe('body fat and body measures (§8)', () => {
  it('worked example: Navy 175 / 92 / 38 → about 22 %', () => {
    const r = bodyFatNavyMale({ heightCm: 175, waistCm: 92, neckCm: 38 });
    expect(r.ok && r.value).toBeCloseTo(22.1, 1);
  });

  it('returns a reason instead of throwing on bad input', () => {
    expect(bodyFatNavyMale({ heightCm: 175, waistCm: 38, neckCm: 40 })).toEqual({
      ok: false,
      reason: 'Waist must be larger than neck',
    });
    expect(bodyFatNavyMale({ heightCm: 175, waistCm: 39, neckCm: 38.9 }).ok).toBe(false);
  });

  it('always carries the South Asian caveat', () => {
    expect(BODY_FAT_LABEL).toBe('Estimate ± 3–4 %, likely reads low for South Asians');
  });

  it('waist-to-height, waist alert and Asian BMI cut-offs', () => {
    expect(waistToHeight(92, 175)).toBe(0.53);
    expect(isWaistToHeightHealthy(0.53)).toBe(false);
    expect(isWaistAlert(90)).toBe(true);
    expect(isWaistAlert(89.9)).toBe(false);
    expect(bmi(80, 175)).toBe(26.1);
    expect(asianBmiCategory(22.9)).toBe('normal');
    expect(asianBmiCategory(23)).toBe('overweight');
    expect(asianBmiCategory(26.1)).toBe('obese');
  });
});

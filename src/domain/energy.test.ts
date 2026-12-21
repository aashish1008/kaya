import { activityMultiplier, bmrKatch, bmrMifflinMale, initialEnergy } from './energy';

describe('energy (§1)', () => {
  it('worked example: 80 kg, 175 cm, 30 y → BMR 1,749, TDEE 2,405 at 1.375', () => {
    expect(bmrMifflinMale(80, 175, 30)).toBeCloseTo(1748.75, 2);
    expect(initialEnergy({ weightKg: 80, heightCm: 175, ageYears: 30, activityLevel: 2 })).toEqual({
      ok: true,
      value: { bmr: 1749, tdee: 2405 },
    });
  });

  it('uses Katch-McArdle when lean mass is known', () => {
    expect(bmrKatch(62.4)).toBeCloseTo(1717.84, 2);
    const r = initialEnergy({
      weightKg: 80,
      heightCm: 175,
      ageYears: 30,
      activityLevel: 1,
      leanMassKg: 62.4,
    });
    expect(r).toEqual({ ok: true, value: { bmr: 1718, tdee: 2061 } });
  });

  it('rejects activity levels outside 1–5 without throwing', () => {
    expect(activityMultiplier(0).ok).toBe(false);
    expect(activityMultiplier(6).ok).toBe(false);
    expect(initialEnergy({ weightKg: 80, heightCm: 175, ageYears: 30, activityLevel: 9 }).ok).toBe(
      false,
    );
  });
});

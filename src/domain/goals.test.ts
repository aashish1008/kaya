import { bodyFatGoalEta, fatToLoseKg, goalProgress, weightGoalEta } from './goals';
import { localDate as d } from './localDate';

const TODAY = d('2026-12-21');

describe('goal ETAs (§9)', () => {
  it('weight goal 80 → 75 kg as a range at 0.75 % and 0.5 %/week', () => {
    expect(weightGoalEta(80, 75, TODAY)).toEqual({
      ok: true,
      value: { minWeeks: 10, maxWeeks: 14, from: '2027-03-01', to: '2027-03-29' },
    });
  });

  it('body-fat goal 22 → 15 % at 80 kg', () => {
    expect(fatToLoseKg(80, 22, 15)).toBeCloseTo(6.588, 3);
    const r = bodyFatGoalEta(80, 22, 15, TODAY);
    expect(r.ok && [r.value.minWeeks, r.value.maxWeeks]).toEqual([14, 21]);
  });

  it('reached or impossible goals return a reason', () => {
    expect(weightGoalEta(75, 75, TODAY)).toEqual({ ok: false, reason: 'Goal reached' });
    expect(weightGoalEta(0, 75, TODAY).ok).toBe(false);
    expect(bodyFatGoalEta(80, 14, 15, TODAY)).toEqual({ ok: false, reason: 'Goal reached' });
  });

  it('progress works for goals going down or up', () => {
    expect(goalProgress(92, 89, 86)).toBe(0.5);
    expect(goalProgress(60, 70, 80)).toBe(0.5);
    expect(goalProgress(92, 95, 86)).toBe(0);
  });
});

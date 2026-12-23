import { localDate as d } from './localDate';
import {
  averageReadings,
  bestE1rmByDate,
  bodyFatSeries,
  measurementChange,
  rangeStart,
  recompositionHint,
  topLifts,
  weighInOutlierPct,
} from './body';

describe('body tracking (§19)', () => {
  it('flags a weigh-in more than 3 % away from the trend', () => {
    expect(weighInOutlierPct(87.2, 84)).toBeCloseTo(3.8, 1);
    expect(weighInOutlierPct(81.4, 84)).toBeCloseTo(-3.1, 1);
    expect(weighInOutlierPct(86.5, 84)).toBeNull(); // 2.98 %
    expect(weighInOutlierPct(80, null)).toBeNull(); // no trend yet
  });

  it('averages two tape readings and asks again when they are more than 2 cm apart', () => {
    expect(averageReadings(91.6, 91.4)).toEqual({ value: 91.5, remeasure: false });
    expect(averageReadings(91, 93)).toEqual({ value: 92, remeasure: false }); // exactly 2 cm
    expect(averageReadings(90, 92.5)).toEqual({ value: 91.3, remeasure: true });
    expect(averageReadings(90, null)).toEqual({ value: 90, remeasure: false });
    expect(averageReadings(null, null)).toBeNull();
  });

  it('latest value and change since the first measurement of a site', () => {
    const rows = [
      { date: d('2026-12-14'), waist_navel_cm: 94, chest_cm: null },
      { date: d('2026-12-20'), waist_navel_cm: 92.5, chest_cm: 101 },
      { date: d('2026-12-27'), waist_navel_cm: 91.5, chest_cm: null },
    ];
    expect(measurementChange(rows, 'waist_navel_cm')).toEqual({
      latest: 91.5,
      change: -2.5,
      first: 94,
    });
    expect(measurementChange(rows, 'chest_cm')).toEqual({ latest: 101, change: 0, first: 101 });
    expect(measurementChange([], 'chest_cm')).toBeNull();
  });

  it('body fat for each measurement with waist and neck (Navy, height 175)', () => {
    const series = bodyFatSeries(
      [
        { date: d('2026-12-14'), waist_navel_cm: 92, neck_cm: 38 },
        { date: d('2026-12-20'), waist_navel_cm: 91, neck_cm: null },
      ],
      175,
    );
    expect(series).toHaveLength(1);
    expect(series[0]?.pct).toBeCloseTo(22, 0);
  });

  it('range start: 4 W and 12 W count back from today, All has none', () => {
    expect(rangeStart('4w', d('2026-12-28'))).toBe('2026-12-01');
    expect(rangeStart('12w', d('2026-12-28'))).toBe('2026-10-06');
    expect(rangeStart('all', d('2026-12-28'))).toBeNull();
  });

  it('best estimated 1RM per day, ignoring sets over 12 reps', () => {
    const series = bestE1rmByDate([
      { date: d('2026-12-14'), weightKg: 40, reps: 10 },
      { date: d('2026-12-14'), weightKg: 42.5, reps: 8 },
      { date: d('2026-12-17'), weightKg: 20, reps: 15 },
      { date: d('2026-12-21'), weightKg: 45, reps: 8 },
    ]);
    expect(series).toEqual([
      { date: '2026-12-14', e1rm: 53.8 },
      { date: '2026-12-21', e1rm: 57 },
    ]);
  });

  it('top lifts: the most-logged compound lifts with a weight, most sessions first', () => {
    const lifts = topLifts(
      [
        { exerciseId: 'bench', sessions: 6, compound: true, loaded: true },
        { exerciseId: 'curl', sessions: 9, compound: false, loaded: true },
        { exerciseId: 'leg_press', sessions: 6, compound: true, loaded: true },
        { exerciseId: 'pullup', sessions: 8, compound: true, loaded: false },
        { exerciseId: 'row', sessions: 2, compound: true, loaded: true },
      ],
      2,
    );
    expect(lifts).toEqual(['bench', 'leg_press']);
  });

  it('recomposition hint only when waist fell ≥ 0.5 cm since last time, a main lift got stronger and weight is not climbing or crashing', () => {
    const base = {
      waists: [92, 91.4],
      e1rmBefore: 50,
      e1rmSince: 52.5,
      trendChangeKg: -0.3,
      weeklyRatePct: -0.5,
    };
    expect(recompositionHint(base)).toBe(true);
    expect(recompositionHint({ ...base, waists: [92, 91.6] })).toBe(false); // 0.4 cm: tape noise
    expect(recompositionHint({ ...base, waists: [91.4] })).toBe(false); // one measurement
    expect(recompositionHint({ ...base, e1rmSince: 50 })).toBe(false); // strength flat
    expect(recompositionHint({ ...base, e1rmBefore: null })).toBe(false); // no lift data
    expect(recompositionHint({ ...base, trendChangeKg: 0.4 })).toBe(false); // weight climbing
    expect(recompositionHint({ ...base, trendChangeKg: null })).toBe(false); // no weigh-ins
    expect(recompositionHint({ ...base, weeklyRatePct: -1.4 })).toBe(false); // losing too fast
  });

  it('edge cases', () => {
    expect(weighInOutlierPct(82.4, 80)).toBeNull(); // exactly 3 %
    expect(weighInOutlierPct(80, 0)).toBeNull();
    expect(averageReadings(null, 90)).toEqual({ value: 90, remeasure: false });
    expect(bodyFatSeries([{ date: d('2026-12-14'), waist_navel_cm: 92, neck_cm: 38 }], 0)).toEqual(
      [],
    );
    expect(
      bodyFatSeries([{ date: d('2026-12-14'), waist_navel_cm: 38, neck_cm: 40 }], 175),
    ).toEqual([]);
    expect(
      bestE1rmByDate([
        { date: d('2026-12-21'), weightKg: 40, reps: 12 },
        { date: d('2026-12-14'), weightKg: 40, reps: 13 },
        { date: d('2026-12-17'), weightKg: 0, reps: 8 },
      ]),
    ).toEqual([{ date: '2026-12-21', e1rm: 56 }]);
    expect(
      measurementChange(
        [
          { date: d('2026-12-27'), waist_navel_cm: 91 },
          { date: d('2026-12-14'), waist_navel_cm: 94 },
        ],
        'waist_navel_cm',
      ),
    ).toEqual({ latest: 91, first: 94, change: -3 });
    const many = Array.from({ length: 6 }, (_, i) => ({
      exerciseId: `l${i}`,
      sessions: 6 - i,
      compound: true,
      loaded: true,
    }));
    expect(
      topLifts([...many, { exerciseId: 'none', sessions: 0, compound: true, loaded: true }]),
    ).toEqual(['l0', 'l1', 'l2', 'l3']);
  });
});

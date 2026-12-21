import { addDays, localDate as d } from './localDate';
import { downsample, trendSeries, weeklyRatePct } from './trend';

const D1 = d('2026-12-14');

describe('trend weight (§4)', () => {
  it('EWMA with α 0.1; missing days carry the trend', () => {
    const s = trendSeries(
      [
        { date: D1, weightKg: 80 },
        { date: addDays(D1, 2), weightKg: 79 },
      ],
      addDays(D1, 3),
    );
    expect(s.map((p) => p.trendKg)).toEqual([80, 80, 79.9, 79.9]);
    expect(s.map((p) => p.rawKg)).toEqual([80, null, 79, null]);
  });

  it('weekly rate from trend[today] vs trend[today − 7]', () => {
    const s = trendSeries(
      [
        { date: D1, weightKg: 100 },
        { date: addDays(D1, 7), weightKg: 90 },
      ],
      addDays(D1, 7),
    );
    expect(weeklyRatePct(s, addDays(D1, 7))).toEqual({ ok: true, value: -1 });
  });

  it('needs 7 days before a weekly rate', () => {
    const s = trendSeries([{ date: D1, weightKg: 80 }], addDays(D1, 3));
    expect(weeklyRatePct(s, addDays(D1, 3)).ok).toBe(false);
  });

  it('handles no weigh-ins', () => {
    expect(trendSeries([], D1)).toEqual([]);
  });

  it('downsamples to at most 365 points, keeping both ends', () => {
    const pts = Array.from({ length: 1000 }, (_, i) => i);
    const out = downsample(pts);
    expect(out).toHaveLength(365);
    expect(out[0]).toBe(0);
    expect(out[364]).toBe(999);
  });
});

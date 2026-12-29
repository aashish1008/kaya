import { localDate as d } from './localDate';
import {
  bucketEnd,
  defaultGrouping,
  goalOnChart,
  groupPoints,
  rangeFrom,
  summarize,
} from './progressSeries';

const p = (date: string, value: number) => ({ date: d(date), value });

describe('progress ranges', () => {
  it('months count by calendar, inclusive of today', () => {
    expect(rangeFrom('1m', d('2026-12-29'))).toEqual({ from: '2026-11-30', to: '2026-12-29' });
    expect(rangeFrom('3m', d('2026-12-29'))).toEqual({ from: '2026-09-30', to: '2026-12-29' });
    expect(rangeFrom('6m', d('2026-12-29')).from).toBe('2026-06-30');
    expect(rangeFrom('1y', d('2026-12-29')).from).toBe('2025-12-30');
    // 31/03 − 1 month clamps to 28/02, so the range starts 01/03.
    expect(rangeFrom('1m', d('2027-03-31')).from).toBe('2027-03-01');
    expect(rangeFrom('1m', d('2028-03-31')).from).toBe('2028-03-01'); // leap year (29/02)
    expect(rangeFrom('all', d('2026-12-29'))).toEqual({ from: null, to: '2026-12-29' });
  });

  it('custom uses the chosen dates, never past today', () => {
    expect(
      rangeFrom('custom', d('2026-12-29'), { from: d('2026-10-01'), to: d('2026-12-28') }),
    ).toEqual({ from: '2026-10-01', to: '2026-12-28' });
    expect(
      rangeFrom('custom', d('2026-12-29'), { from: d('2026-12-01'), to: d('2027-02-01') }).to,
    ).toBe('2026-12-29');
  });

  it('a sensible grouping for each range', () => {
    expect(defaultGrouping('1m')).toBe('day');
    expect(defaultGrouping('3m')).toBe('week');
    expect(defaultGrouping('6m')).toBe('week');
    expect(defaultGrouping('1y')).toBe('month');
    expect(defaultGrouping('all')).toBe('month');
    expect(defaultGrouping('custom', { from: d('2026-11-01'), to: d('2026-12-29') })).toBe('day');
    expect(defaultGrouping('custom', { from: d('2026-03-01'), to: d('2026-12-29') })).toBe('week');
    expect(defaultGrouping('custom', { from: d('2024-01-01'), to: d('2026-12-29') })).toBe('month');
  });
});

describe('grouping readings', () => {
  const readings = [
    p('2026-12-14', 109), // Mon, week 1
    p('2026-12-16', 108),
    p('2026-12-20', 107), // Sun, still week 1
    p('2026-12-21', 107.5), // Mon, week 2
    p('2026-12-21', 106.5), // same day twice
  ];

  it('day: one bucket per day, mean of that day', () => {
    const b = groupPoints(readings, 'day', 'mean', null);
    expect(b.map((x) => [x.start, x.value, x.n])).toEqual([
      ['2026-12-14', 109, 1],
      ['2026-12-16', 108, 1],
      ['2026-12-20', 107, 1],
      ['2026-12-21', 107, 2],
    ]);
  });

  it('week: Monday to Sunday, mean and count', () => {
    const b = groupPoints(readings, 'week', 'mean', null);
    expect(b.map((x) => [x.start, x.value, x.n])).toEqual([
      ['2026-12-14', 108, 3],
      ['2026-12-21', 107, 2],
    ]);
  });

  it('month: calendar month; strength takes the best, not the mean', () => {
    const lifts = [p('2026-11-10', 60), p('2026-11-24', 65), p('2026-12-08', 64)];
    expect(groupPoints(lifts, 'month', 'max', null).map((x) => [x.start, x.value])).toEqual([
      ['2026-11-01', 65],
      ['2026-12-01', 64],
    ]);
  });

  it('a bucket cut by the range start is placed at the range start', () => {
    const b = groupPoints([p('2026-12-17', 108)], 'week', 'mean', d('2026-12-16'));
    expect(b[0]).toMatchObject({ start: '2026-12-14', date: '2026-12-16' });
  });
});

describe('bucket ends and month clamping', () => {
  it('a month bucket cut by the range start sits at the range start', () => {
    const b = groupPoints([p('2026-09-30', 110)], 'month', 'mean', d('2026-09-30'));
    expect(b[0]).toMatchObject({ start: '2026-09-01', date: '2026-09-30' });
  });

  it('last day of a day, week and month', () => {
    expect(bucketEnd(d('2026-12-29'), 'day')).toBe('2026-12-29');
    expect(bucketEnd(d('2026-12-28'), 'week')).toBe('2027-01-03');
    expect(bucketEnd(d('2026-02-01'), 'month')).toBe('2026-02-28');
    expect(bucketEnd(d('2028-02-01'), 'month')).toBe('2028-02-29');
  });
});

describe('summary', () => {
  it('change and a weekly rate from the first and last readings', () => {
    const s = summarize([p('2026-10-01', 110), p('2026-11-01', 109), p('2026-12-24', 108)]);
    expect(s).toMatchObject({
      first: '2026-10-01',
      last: '2026-12-24',
      firstValue: 110,
      lastValue: 108,
      change: -2,
      days: 84,
    });
    expect(s?.perWeek).toBeCloseTo(-2 / 12, 5);
  });

  it('under 14 days apart there is no rate; one or no reading gives nothing', () => {
    expect(summarize([p('2026-12-20', 108), p('2026-12-29', 107.6)])?.perWeek).toBeNull();
    expect(summarize([p('2026-12-29', 108)])).toBeNull();
    expect(summarize([])).toBeNull();
  });
});

describe('goal on the chart', () => {
  it('near goals are drawn, far ones named, no readings means not drawn', () => {
    expect(goalOnChart(107, [110, 108.4])).toBe(true);
    expect(goalOnChart(90, [110, 108.4])).toBe(false);
    expect(goalOnChart(111.5, [110, 108.4])).toBe(true);
    expect(goalOnChart(90, [])).toBe(false);
  });
});

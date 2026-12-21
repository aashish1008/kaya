import { TREND_ALPHA } from './constants';
import { addDays, daysBetween, type LocalDate } from './localDate';
import { fail, ok, type Result } from './result';

export type WeightEntry = { date: LocalDate; weightKg: number };
export type TrendPoint = { date: LocalDate; rawKg: number | null; trendKg: number };

/**
 * §4 EWMA trend, one point per calendar day from the first weigh-in to `through`.
 * Days without a weigh-in carry the trend forward. Later duplicates of a date win.
 */
export function trendSeries(entries: readonly WeightEntry[], through: LocalDate): TrendPoint[] {
  if (entries.length === 0) return [];
  const byDate = new Map<string, number>();
  for (const e of entries) byDate.set(e.date, e.weightKg);
  const dates = [...byDate.keys()].sort();
  const first = dates[0] as LocalDate;
  const span = daysBetween(first, through);
  if (span < 0) return [];

  const out: TrendPoint[] = [];
  let trend = byDate.get(first) as number;
  for (let i = 0; i <= span; i++) {
    const date = addDays(first, i);
    const raw = byDate.get(date) ?? null;
    if (raw != null && i > 0) trend = trend + TREND_ALPHA * (raw - trend);
    out.push({ date, rawKg: raw, trendKg: round2(trend) });
  }
  return out;
}

export function trendOn(series: readonly TrendPoint[], date: LocalDate): number | null {
  return series.find((p) => p.date === date)?.trendKg ?? null;
}

/** §4 weekly rate: (trend[today] − trend[today−7]) / trend[today−7] × 100. Negative = loss. */
export function weeklyRatePct(series: readonly TrendPoint[], date: LocalDate): Result<number> {
  const now = trendOn(series, date);
  const before = trendOn(series, addDays(date, -7));
  if (now == null || before == null) return fail('Need 7 days of weigh-ins for a weekly rate');
  return ok(round2(((now - before) / before) * 100));
}

/**
 * Downsample a series for charts (RELIABILITY §5: at most 365 points), always keeping
 * the first and last points.
 */
export function downsample<T>(points: readonly T[], max = 365): T[] {
  if (points.length <= max) return [...points];
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)] as T);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

import { bodyFatNavyMale } from './bodyfat';
import {
  PROGRESS_RANGE_DAYS,
  RECOMP_MAX_LOSS_PCT_WEEK,
  RECOMP_WAIST_DROP_CM,
  REMEASURE_GAP_CM,
  RULE_EPSILON,
  STRENGTH_TOP_LIFTS,
  WEIGH_IN_OUTLIER_PCT,
} from './constants';
import { addDays, type LocalDate } from './localDate';
import { e1rmEpley } from './progression';

const r1 = (n: number) => Math.round(n * 10) / 10;

/** §19 / RELIABILITY: % away from the trend when more than 3 %, else null (also with no trend). */
export function weighInOutlierPct(weightKg: number, trendKg: number | null): number | null {
  if (trendKg == null || trendKg <= 0) return null;
  const pct = ((weightKg - trendKg) / trendKg) * 100;
  return Math.abs(pct) > WEIGH_IN_OUTLIER_PCT + RULE_EPSILON ? r1(pct) : null;
}

/** Two tape readings → their mean (0.1 cm) and whether to measure again (> 2 cm apart). */
export function averageReadings(
  a: number | null,
  b: number | null,
): { value: number; remeasure: boolean } | null {
  if (a == null && b == null) return null;
  if (a == null || b == null) return { value: r1((a ?? b) as number), remeasure: false };
  return { value: r1((a + b) / 2), remeasure: Math.abs(a - b) > REMEASURE_GAP_CM + RULE_EPSILON };
}

/** Latest value of one site and its change since the first measurement of it. */
export function measurementChange<K extends string>(
  rows: readonly ({ date: LocalDate } & Partial<Record<K, number | null>>)[],
  site: K,
): { latest: number; first: number; change: number } | null {
  const vals = [...rows]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .flatMap((r) => (r[site] != null ? [r[site] as number] : []));
  if (!vals.length) return null;
  const first = vals[0] as number;
  const latest = vals[vals.length - 1] as number;
  return { latest, first, change: r1(latest - first) };
}

/** §8 Navy body fat for every measurement that has waist and neck. */
export function bodyFatSeries(
  rows: readonly { date: LocalDate; waist_navel_cm: number | null; neck_cm: number | null }[],
  heightCm: number,
): { date: LocalDate; pct: number }[] {
  return rows.flatMap((r) => {
    if (r.waist_navel_cm == null || r.neck_cm == null) return [];
    const bf = bodyFatNavyMale({ waistCm: r.waist_navel_cm, neckCm: r.neck_cm, heightCm });
    return bf.ok ? [{ date: r.date, pct: bf.value }] : [];
  });
}

export type ProgressRange = '4w' | '12w' | 'all';

/** First date shown for a range (inclusive), or null for All. */
export function rangeStart(range: ProgressRange, today: LocalDate): LocalDate | null {
  return range === 'all' ? null : addDays(today, 1 - PROGRESS_RANGE_DAYS[range]);
}

/** Best Epley estimate per day (sets over 12 reps give none), oldest first. */
export function bestE1rmByDate(
  sets: readonly { date: LocalDate; weightKg: number; reps: number }[],
): { date: LocalDate; e1rm: number }[] {
  const best = new Map<LocalDate, number>();
  for (const s of sets) {
    const e = e1rmEpley(s.weightKg, s.reps);
    if (e != null && e > (best.get(s.date) ?? 0)) best.set(s.date, e);
  }
  return [...best.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, e1rm]) => ({ date, e1rm }));
}

/** Strength tab: the most-logged compound lifts you load with a weight (most sessions first). */
export function topLifts(
  lifts: readonly { exerciseId: string; sessions: number; compound: boolean; loaded: boolean }[],
  n = STRENGTH_TOP_LIFTS,
): string[] {
  return lifts
    .map((l, i) => ({ ...l, i }))
    .filter((l) => l.compound && l.loaded && l.sessions > 0)
    .sort((a, b) => b.sessions - a.sessions || a.i - b.i)
    .slice(0, n)
    .map((l) => l.exerciseId);
}

/**
 * §6 / §19 recomposition hint: waist down ≥ 0.5 cm between the last two measurements, a main
 * lift's best e1RM higher since the previous measurement than before it, and the weight trend
 * between the two measurements not rising, while not falling faster than 1 % a week.
 * All conditions must hold; any missing data means no hint.
 */
export function recompositionHint(input: {
  waists: readonly number[];
  e1rmBefore: number | null;
  e1rmSince: number | null;
  trendChangeKg: number | null;
  weeklyRatePct: number | null;
}): boolean {
  const { waists, e1rmBefore, e1rmSince, trendChangeKg, weeklyRatePct } = input;
  if (waists.length < 2) return false;
  const drop = (waists[waists.length - 1] as number) - (waists[waists.length - 2] as number);
  if (drop > -RECOMP_WAIST_DROP_CM + RULE_EPSILON) return false;
  if (e1rmBefore == null || e1rmSince == null || e1rmSince <= e1rmBefore) return false;
  if (trendChangeKg == null || trendChangeKg > 0) return false;
  if (weeklyRatePct != null && weeklyRatePct < -RECOMP_MAX_LOSS_PCT_WEEK) return false;
  return true;
}

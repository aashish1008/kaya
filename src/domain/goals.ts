import { FAT_GOAL_BUFFER, GOAL_RATES_PCT, WEIGHT_GOAL_BUFFER } from './constants';
import { addDays, type LocalDate } from './localDate';
import { fail, ok, type Result } from './result';

export type EtaRange = { minWeeks: number; maxWeeks: number; from: LocalDate; to: LocalDate };

const [SLOW_RATE, FAST_RATE] = GOAL_RATES_PCT;

/** §9: kg of fat to lose to reach `targetBfPct` (keeping lean mass). */
export function fatToLoseKg(weightKg: number, bfPct: number, targetBfPct: number): number {
  const bf = bfPct / 100;
  const target = targetBfPct / 100;
  return (weightKg * (bf - target)) / (1 - target);
}

/** §9: weeks to a body-fat goal at `ratePct` %/week, with a 25 % buffer. */
export function bodyFatGoalWeeks(
  weightKg: number,
  bfPct: number,
  targetBfPct: number,
  ratePct: number,
): number {
  return (
    (fatToLoseKg(weightKg, bfPct, targetBfPct) / ((weightKg * ratePct) / 100)) * FAT_GOAL_BUFFER
  );
}

/** §9: weeks to a weight goal at `ratePct` %/week, with a 10 % buffer. */
export function weightGoalWeeks(trendKg: number, targetKg: number, ratePct: number): number {
  return ((trendKg - targetKg) / ((trendKg * ratePct) / 100)) * WEIGHT_GOAL_BUFFER;
}

function range(today: LocalDate, weeksAt: (rate: number) => number): EtaRange {
  const minWeeks = Math.ceil(weeksAt(FAST_RATE));
  const maxWeeks = Math.ceil(weeksAt(SLOW_RATE));
  return {
    minWeeks,
    maxWeeks,
    from: addDays(today, minWeeks * 7),
    to: addDays(today, maxWeeks * 7),
  };
}

/** ETA as a range (0.75 % and 0.5 % per week), never a single date. */
export function weightGoalEta(
  trendKg: number,
  targetKg: number,
  today: LocalDate,
): Result<EtaRange> {
  if (trendKg <= 0) return fail('Need a weigh-in first');
  if (targetKg >= trendKg) return fail('Goal reached');
  return ok(range(today, (r) => weightGoalWeeks(trendKg, targetKg, r)));
}

export function bodyFatGoalEta(
  weightKg: number,
  bfPct: number,
  targetBfPct: number,
  today: LocalDate,
): Result<EtaRange> {
  if (weightKg <= 0) return fail('Need a weigh-in first');
  if (targetBfPct <= 0 || targetBfPct >= 100)
    return fail('Body-fat goal must be between 0 and 100 %');
  if (targetBfPct >= bfPct) return fail('Goal reached');
  return ok(range(today, (r) => bodyFatGoalWeeks(weightKg, bfPct, targetBfPct, r)));
}

/** Progress 0–1 from start to target (works for goals going down or up). */
export function goalProgress(start: number, current: number, target: number): number {
  if (start === target) return 1;
  return Math.min(1, Math.max(0, (start - current) / (start - target)));
}

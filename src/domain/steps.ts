import {
  STEP_BASELINE_DAYS,
  STEP_BASELINE_MIN_DAYS,
  STEP_RAMP_PER_WEEK,
  STEP_TARGET_CAP,
  STEP_TARGET_MAX,
} from './constants';
import { fail, ok, type Result } from './result';
import { mean, roundTo } from './rounding';

/** Baseline = average of the first 7 days with steps entered (needs ≥ 3 of them). */
export function stepBaseline(firstDays: readonly (number | null)[]): Result<number> {
  const logged = firstDays
    .slice(0, STEP_BASELINE_DAYS)
    .filter((s): s is number => s != null && s > 0);
  if (logged.length < STEP_BASELINE_MIN_DAYS) {
    return fail(`Enter steps on at least ${STEP_BASELINE_MIN_DAYS} days to set a baseline`);
  }
  return ok(roundTo(mean(logged), 100));
}

/**
 * §16 step target: baseline + 1,000 per week since the baseline week, up to the cap
 * (8,000 default, 10,000 max). Never below the user's own baseline.
 */
export function stepTarget(
  baseline: number,
  weeksSinceBaseline: number,
  cap: number = STEP_TARGET_CAP,
): number {
  const ceiling = Math.min(Math.max(cap, 0), STEP_TARGET_MAX);
  const ramped = baseline + STEP_RAMP_PER_WEEK * Math.max(0, Math.floor(weeksSinceBaseline));
  return roundTo(Math.max(baseline, Math.min(ramped, ceiling)), 100);
}

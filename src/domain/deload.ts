import { DELOAD_EVERY_WEEKS, DELOAD_LOAD_DROP, DELOAD_RIR } from './constants';
import type { Level, Prescription } from './progression';
import { roundToIncrement } from './rounding';

export type DeloadReason = 'e1rm_falling' | 'joint_pain' | 'poor_sleep' | 'scheduled';

/**
 * §13 beginner: reactive only — suggest when the same lift's e1RM fell in 2 consecutive
 * sessions (`e1rms` oldest first, ≥ 3 values), or the user flags joint pain / poor sleep.
 */
export function beginnerDeloadReasons(input: {
  e1rmsByLift: readonly (readonly number[])[];
  jointPain: boolean;
  poorSleep: boolean;
}): DeloadReason[] {
  const reasons: DeloadReason[] = [];
  const falling = input.e1rmsByLift.some((s) => {
    if (s.length < 3) return false;
    const [a, b, c] = s.slice(-3) as [number, number, number];
    return b < a && c < b;
  });
  if (falling) reasons.push('e1rm_falling');
  if (input.jointPain) reasons.push('joint_pain');
  if (input.poorSleep) reasons.push('poor_sleep');
  return reasons;
}

/**
 * §13 scheduled deload: intermediate every 5–6 weeks, advanced every 4–6.
 * 'suggest' from the earliest week, 'due' at the latest.
 */
export function scheduledDeload(
  level: Level,
  weeksSinceDeload: number,
): 'none' | 'suggest' | 'due' {
  if (level === 'beginner') return 'none';
  const [earliest, latest] = DELOAD_EVERY_WEEKS[level];
  if (weeksSinceDeload >= latest) return 'due';
  if (weeksSinceDeload >= earliest) return 'suggest';
  return 'none';
}

/** §13 deload week: same exercises, half the sets (rounded up), load same or −10 %, RIR 3–4. */
export function deloadPrescription(
  p: Prescription,
  weightKg: number,
  incrementKg: number,
): { sets: number; weightKg: number; lighterWeightKg: number; rir: { min: number; max: number } } {
  return {
    sets: Math.ceil(p.sets / 2),
    weightKg,
    lighterWeightKg: Math.max(0, roundToIncrement(weightKg * (1 - DELOAD_LOAD_DROP), incrementKg)),
    rir: { min: DELOAD_RIR[0], max: DELOAD_RIR[1] },
  };
}

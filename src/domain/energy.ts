import { ACTIVITY_MULTIPLIERS, KATCH, MIFFLIN_MALE } from './constants';
import { fail, ok, type Result } from './result';

/** Mifflin-St Jeor, male (ALGORITHMS.md §1). Unrounded kcal/day. */
export function bmrMifflinMale(weightKg: number, heightCm: number, ageYears: number): number {
  return (
    MIFFLIN_MALE.kg * weightKg +
    MIFFLIN_MALE.cm * heightCm +
    MIFFLIN_MALE.age * ageYears +
    MIFFLIN_MALE.constant
  );
}

/** Katch-McArdle; only used when lean mass is known from DXA. */
export function bmrKatch(leanMassKg: number): number {
  return KATCH.constant + KATCH.perLbmKg * leanMassKg;
}

/** Activity level 1–5 → multiplier. */
export function activityMultiplier(level: number): Result<number> {
  const m = ACTIVITY_MULTIPLIERS[level - 1];
  return m === undefined ? fail(`Activity level must be 1–5, got ${level}`) : ok(m);
}

export type EnergyEstimate = { bmr: number; tdee: number };

/** Starting estimate: rounded BMR and TDEE (TDEE from the unrounded BMR). */
export function initialEnergy(input: {
  weightKg: number;
  heightCm: number;
  ageYears: number;
  activityLevel: number;
  leanMassKg?: number | null;
}): Result<EnergyEstimate> {
  const mult = activityMultiplier(input.activityLevel);
  if (!mult.ok) return mult;
  const bmr =
    input.leanMassKg != null
      ? bmrKatch(input.leanMassKg)
      : bmrMifflinMale(input.weightKg, input.heightCm, input.ageYears);
  return ok({ bmr: Math.round(bmr), tdee: Math.round(bmr * mult.value) });
}

export const STARTING_ESTIMATE_LABEL =
  'Starting estimate. Indian adults often run lower; the app corrects this from your logs after 2–3 weeks.';

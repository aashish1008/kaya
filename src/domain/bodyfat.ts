import { BMI_ASIAN, NAVY_ERROR_LABEL, WAIST_ALERT_CM, WHTR_TARGET } from './constants';
import { fail, ok, type Result } from './result';

/** US Navy body-fat %, male, cm (ALGORITHMS.md §8). Always show with BODY_FAT_LABEL. */
export function bodyFatNavyMale(input: {
  waistCm: number;
  neckCm: number;
  heightCm: number;
}): Result<number> {
  const { waistCm, neckCm, heightCm } = input;
  if (waistCm <= neckCm) return fail('Waist must be larger than neck');
  if (heightCm <= 0) return fail('Height missing');
  const bf =
    495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450;
  if (!Number.isFinite(bf) || bf < 2 || bf > 60)
    return fail('Measurements give an implausible result; re-measure');
  return ok(Math.round(bf * 10) / 10);
}

export const BODY_FAT_LABEL = `Estimate ${NAVY_ERROR_LABEL}`;

export function leanMassKg(weightKg: number, bfPct: number): number {
  return weightKg * (1 - bfPct / 100);
}

/** Waist-to-height ratio; target < 0.5 (NICE). */
export function waistToHeight(waistCm: number, heightCm: number): number {
  return Math.round((waistCm / heightCm) * 100) / 100;
}

export function isWaistToHeightHealthy(ratio: number): boolean {
  return ratio < WHTR_TARGET;
}

/** South Asian men: waist ≥ 90 cm = very high risk. */
export function isWaistAlert(waistCm: number): boolean {
  return waistCm >= WAIST_ALERT_CM;
}

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

export type AsianBmiCategory = 'underweight' | 'normal' | 'overweight' | 'obese';

/** WHO Asia-Pacific cut-offs: ≥ 23 overweight, ≥ 25 obese. */
export function asianBmiCategory(value: number): AsianBmiCategory {
  if (value < BMI_ASIAN.underweight) return 'underweight';
  if (value < BMI_ASIAN.overweight) return 'normal';
  if (value < BMI_ASIAN.obese) return 'overweight';
  return 'obese';
}

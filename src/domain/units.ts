/**
 * Imperial is accepted as input only (CLAUDE.md): everything is stored and shown in metric.
 * Exact factors: 1 in = 2.54 cm, 1 lb = 0.45359237 kg.
 */
export const CM_PER_IN = 2.54;
export const KG_PER_LB = 0.45359237;

export type LengthUnit = 'cm' | 'in';
export type WeightUnit = 'kg' | 'lb';
/** Height can also be typed as feet + inches (5 ft 9 in); stored in cm like every length. */
export type HeightUnit = LengthUnit | 'ft';
export type UnitPrefs = { length: LengthUnit; weight: WeightUnit; height?: HeightUnit };
export const METRIC: UnitPrefs = { length: 'cm', weight: 'kg', height: 'cm' };

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/** A typed length in `unit` → cm, to 0.1 cm. */
export function toCm(value: number, unit: LengthUnit): number {
  return unit === 'cm' ? value : round(value * CM_PER_IN, 1);
}

/** cm → the unit shown in the field while typing, to 0.1. */
export function fromCm(cm: number, unit: LengthUnit): number {
  return unit === 'cm' ? cm : round(cm / CM_PER_IN, 1);
}

/** A typed body weight in `unit` → kg, to 0.1 kg (gym loads: see toLoadKg). Range checks run after conversion. */
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : round(value * KG_PER_LB, 1);
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : round(kg / KG_PER_LB, 1);
}

/** A typed gym load → kg to 0.01 (plates in lb, e.g. 45 lb → 20.41 kg; not snapped to the kg increment). */
export function toLoadKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : round(value * KG_PER_LB, 2);
}

const IN_PER_FT = 12;

/** Feet + inches → cm, to 0.1 cm (5 ft 9 in → 175.3). Missing inches count as 0. */
export function feetInchesToCm(feet: number, inches: number | null): number {
  return round((feet * IN_PER_FT + (inches ?? 0)) * CM_PER_IN, 1);
}

/** cm → feet + inches for the field, inches to the nearest 0.5 (12 in carries to a foot). */
export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round((cm / CM_PER_IN) * 2) / 2;
  return { feet: Math.floor(total / IN_PER_FT), inches: total % IN_PER_FT };
}

/** The inches part of a feet + inches height: 0 up to (not including) 12; empty is fine. */
export function validInches(inches: number | null): boolean {
  return inches == null || (inches >= 0 && inches < IN_PER_FT);
}

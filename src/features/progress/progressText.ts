import type { Measurement } from '../../db/schema';
import { formatDisplayDate, type LocalDate } from '../../domain/localDate';

/** Tape sites in the order of the Add measurement mockup. */
export const SITES: {
  key: keyof Measurement & `${string}_cm`;
  label: string;
  short: string;
  how: string;
}[] = [
  {
    key: 'waist_navel_cm',
    label: 'Waist (belly button)',
    short: 'Waist',
    how: 'At the belly button, after breathing out',
  },
  { key: 'neck_cm', label: 'Neck', short: 'Neck', how: 'Just below the Adam’s apple' },
  {
    key: 'chest_cm',
    label: 'Chest (nipple line)',
    short: 'Chest',
    how: 'At the nipple line, after a normal breath out',
  },
  {
    key: 'arm_cm',
    label: 'Arm (flexed, right)',
    short: 'Arm',
    how: 'Biceps peak, flexed, right arm',
  },
  {
    key: 'thigh_cm',
    label: 'Thigh (mid, right)',
    short: 'Thigh',
    how: 'Halfway between hip and knee, right leg',
  },
  { key: 'hips_cm', label: 'Hips (optional)', short: 'Hips', how: 'Widest point of the buttocks' },
];

/** "▼ 2.5 cm", "▲ 0.5 kg", "± 0" (triangles, never red). */
export function changeText(change: number, unit: string): string {
  const v = Math.round(change * 10) / 10;
  if (v === 0) return '± 0';
  return `${v < 0 ? '▼' : '▲'} ${Math.abs(v).toFixed(1)} ${unit}`;
}

/** "14/12/2026" (DD/MM/YYYY without the weekday). */
export const dateOnly = (d: LocalDate) => formatDisplayDate(d).replace(/^\S+ /, '');

/** Arm and chest going up is good (muscle); everything else going down is good. Never red. */
export function isGoodChange(key: string, change: number): boolean {
  return key === 'arm_cm' || key === 'chest_cm' ? change > 0 : change < 0;
}

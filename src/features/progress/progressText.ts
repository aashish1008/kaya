import type { Measurement } from '../../db/schema';
import { formatDisplayDate, formatShortDate, type LocalDate } from '../../domain/localDate';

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

/** "14/12/2026" (DD/MM/YYYY without the weekday). */
export const dateOnly = (d: LocalDate) => formatDisplayDate(d).replace(/^\S+ /, '');

/** Arm and chest going up is good (muscle); everything else going down is good. Never red. */
export function isGoodChange(key: string, change: number): boolean {
  return key === 'arm_cm' || key === 'chest_cm' ? change > 0 : change < 0;
}

/** "in the last 3 months", "since you started", "between 01/10 and 28/12". */
export function periodWords(
  period: '1m' | '3m' | '6m' | '1y' | 'all' | 'custom',
  from: LocalDate | null,
  to: LocalDate,
): string {
  const dm = (d: LocalDate) => formatShortDate(d).slice(0, 5);
  switch (period) {
    case '1m':
      return 'in the last month';
    case '3m':
      return 'in the last 3 months';
    case '6m':
      return 'in the last 6 months';
    case '1y':
      return 'in the last year';
    case 'all':
      return 'since you started';
    default:
      return from ? `between ${dm(from)} and ${dm(to)}` : `up to ${dm(to)}`;
  }
}

/** "How to read this", per metric (Progress chart). */
export const HOW_TO_READ: Record<'weight' | 'waist' | 'bodyfat' | 'strength', string> = {
  weight:
    'Your weight goes up and down by up to a kilo a day with water and food. The green line is your trend: a smoothed average that ignores those daily jumps, so it shows where you are really heading. On Day, the grey dots are each weigh-in. On Week or Month, each point is the average of that week or month. The summary at the top compares your trend at the start and end of the range.',
  waist:
    'Each point is your waist at the belly button (each measurement is the average of two readings). On Week or Month, a point is the average of that week or month. Waist going down while strength holds is the clearest sign you are losing fat.',
  bodyfat:
    'Body fat here is an estimate from your waist, neck and height (US Navy method), usually within 3–4 % and often reading low. Watch the direction over weeks, not the exact number.',
  strength:
    'Each point is your best estimated 1-rep max for this lift: what one all-out rep would be, worked out from your best set (reps of 12 or fewer). On Week or Month it is the best of that week or month. Up means stronger.',
};

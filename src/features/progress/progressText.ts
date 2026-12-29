import type { Measurement } from '../../db/schema';
import {
  addDays,
  formatDisplayDate,
  formatShortDate,
  type LocalDate,
} from '../../domain/localDate';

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

type PeriodKey = '1m' | '3m' | '6m' | '1y' | 'all' | 'custom';
export type ProgressMetric = 'weight' | 'waist' | 'bodyfat' | 'strength';

/** "21/12", or "21/12/2025" when the year is not this year. */
export function shortDate(d: LocalDate, today: LocalDate): string {
  const full = formatShortDate(d);
  return d.slice(0, 4) === today.slice(0, 4) ? full.slice(0, 5) : full;
}

const PERIOD_WORDS: Record<Exclude<PeriodKey, 'all' | 'custom'>, string> = {
  '1m': 'in the last month',
  '3m': 'in the last 3 months',
  '6m': 'in the last 6 months',
  '1y': 'in the last year',
};

/**
 * Words for the period a summary covers, never longer than the readings: "in the last 3 months";
 * "since 28/09" when the readings start more than 7 days into the range (or on All); "between
 * 15/06 and 30/08" for a range that ends before today; a custom range otherwise names its dates.
 */
export function rangeWords(x: {
  period: PeriodKey;
  from: LocalDate | null;
  to: LocalDate;
  today: LocalDate;
  first: LocalDate;
  last: LocalDate;
}): string {
  const sd = (d: LocalDate) => shortDate(d, x.today);
  if (x.to < x.today) return `between ${sd(x.first)} and ${sd(x.last)}`;
  if (!x.from || x.first > addDays(x.from, 7)) return `since ${sd(x.first)}`;
  if (x.period === 'all' || x.period === 'custom') return `between ${sd(x.from)} and ${sd(x.to)}`;
  return PERIOD_WORDS[x.period];
}

/**
 * The summary sentence from the first (a) and last (b) value in range. Weight adds a weekly rate
 * (never "0.0 kg a week"); body fat is whole percentage points from the rounded values, always
 * an estimate; strength is whole kg, first vs latest workout. `good`: the rounded change is in
 * the helpful direction (down, or up for strength).
 */
export function summaryText(x: {
  metric: ProgressMetric;
  a: number;
  b: number;
  perWeek: number | null;
  words: string;
}): { text: string; good: boolean } {
  const whole = x.metric === 'bodyfat' || x.metric === 'strength';
  const r = (v: number) => (whole ? Math.round(v) : Math.round(v * 10) / 10);
  const change = Math.round((r(x.b) - r(x.a)) * 10) / 10;
  const good = x.metric === 'strength' ? change > 0 : change < 0;
  if (change === 0) {
    return {
      text: `No change ${x.words}${x.metric === 'bodyfat' ? ' (estimate)' : ''}`,
      good: false,
    };
  }
  const dir = change < 0 ? 'Down' : 'Up';
  const size = Math.abs(change);
  if (x.metric === 'bodyfat') {
    return {
      text: `${dir} ${size} percentage point${size === 1 ? '' : 's'} ${x.words} (estimate)`,
      good,
    };
  }
  if (x.metric === 'strength') {
    return {
      text: `${dir} ${size} kg ${x.words} (estimated 1-rep max, first vs latest workout)`,
      good,
    };
  }
  const unit = x.metric === 'waist' ? 'cm' : 'kg';
  let rate = '';
  if (x.metric === 'weight' && x.perWeek != null) {
    const pw = Math.abs(x.perWeek);
    rate = pw < 0.05 ? ' · under 0.1 kg a week' : ` · about ${pw.toFixed(1)} kg a week`;
  }
  return { text: `${dir} ${size.toFixed(1)} ${unit} ${x.words}${rate}`, good };
}

/** "How to read this", per metric (Progress chart). */
export const HOW_TO_READ: Record<ProgressMetric, string> = {
  weight:
    'Your weight can swing 1–2 kg a day with water, salt and food. The big number and the lime line on Day are your trend: a smoothed average of roughly your last 10 weigh-ins, so it moves slowly and can sit behind the scale for a week or two. The grey dots are each weigh-in. On Week or Month, the line joins the average of each week or month instead. The summary at the top always compares your trend on the first and last weigh-in in the range, so it can differ a little from the points.',
  waist:
    'Each point is your waist at the belly button, usually the average of two readings. On Week or Month, a point is the average of that week or month. Waist going down while your lifts hold is a good sign you are losing fat.',
  bodyfat:
    'Body fat here is an estimate from your waist, neck and height (US Navy method). It is usually within 3–4 percentage points and often reads low, especially for South Asians. Watch the direction over weeks, not the exact number.',
  strength:
    'Each point is your estimated 1-rep max for this lift: roughly what one all-out rep would be, worked out from your best set of 12 reps or fewer. On Week or Month it is the best of that week or month. The summary compares your first and latest workout in the range. Up means stronger.',
};

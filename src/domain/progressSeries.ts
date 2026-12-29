/**
 * Progress periods (§19, v1.2.0): which dates a range covers, readings grouped by day, week
 * (Monday–Sunday) or calendar month, and the change over the range in words-ready numbers.
 */
import { addDays, addMonths, daysBetween, startOfWeekMonday, type LocalDate } from './localDate';

export type Period = '1m' | '3m' | '6m' | '1y' | 'all' | 'custom';
export type Grouping = 'day' | 'week' | 'month';
export type DateRange = { from: LocalDate; to: LocalDate };
export type Reading = { date: LocalDate; value: number };
export type Bucket = {
  /** First day of the day / week / month. */
  start: LocalDate;
  /** Where the point is drawn: the start, or the range start when the range cuts the bucket. */
  date: LocalDate;
  value: number;
  /** Readings in the bucket. */
  n: number;
};

const MONTHS: Record<Exclude<Period, 'all' | 'custom'>, number> = {
  '1m': 1,
  '3m': 3,
  '6m': 6,
  '1y': 12,
};

/** Dates a period covers, inclusive. Months count by calendar; All has no start. */
export function rangeFrom(
  period: Period,
  today: LocalDate,
  custom?: DateRange,
): { from: LocalDate | null; to: LocalDate } {
  if (period === 'all') return { from: null, to: today };
  if (period === 'custom') {
    if (!custom) return { from: null, to: today };
    const to = custom.to > today ? today : custom.to;
    return { from: custom.from > to ? to : custom.from, to };
  }
  return { from: addDays(addMonths(today, -MONTHS[period]), 1), to: today };
}

/** Grouping that keeps the chart readable for a period (the user can still change it). */
export function defaultGrouping(period: Period, custom?: DateRange): Grouping {
  if (period === '1m') return 'day';
  if (period === '3m' || period === '6m') return 'week';
  if (period === 'custom' && custom) {
    const days = daysBetween(custom.from, custom.to) + 1;
    return days <= 62 ? 'day' : days <= 366 ? 'week' : 'month';
  }
  return 'month';
}

const startOf = (date: LocalDate, g: Grouping): LocalDate =>
  g === 'day'
    ? date
    : g === 'week'
      ? startOfWeekMonday(date)
      : (`${date.slice(0, 8)}01` as LocalDate);

/** Last day of the day / week (Sunday) / calendar month that starts on `start`. */
export function bucketEnd(start: LocalDate, g: Grouping): LocalDate {
  if (g === 'day') return start;
  if (g === 'week') return addDays(start, 6);
  return addDays(addMonths(start, 1), -1);
}

/** Readings grouped by day, week or month: mean (or best, for strength) and count. */
export function groupPoints(
  points: readonly Reading[],
  g: Grouping,
  agg: 'mean' | 'max',
  from: LocalDate | null,
): Bucket[] {
  const groups = new Map<LocalDate, number[]>();
  for (const p of [...points].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    const k = startOf(p.date, g);
    groups.set(k, [...(groups.get(k) ?? []), p.value]);
  }
  return [...groups].map(([start, values]) => ({
    start,
    date: from && start < from ? from : start,
    value: agg === 'max' ? Math.max(...values) : values.reduce((a, b) => a + b, 0) / values.length,
    n: values.length,
  }));
}

/** Change between the first and last reading, and per week when they are ≥ `minDays` apart. */
export function summarize(
  points: readonly Reading[],
  minDays = 14,
): {
  first: LocalDate;
  last: LocalDate;
  firstValue: number;
  lastValue: number;
  change: number;
  days: number;
  perWeek: number | null;
} | null {
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const a = sorted[0];
  const b = sorted[sorted.length - 1];
  if (!a || !b) return null;
  const days = daysBetween(a.date, b.date);
  const change = b.value - a.value;
  return {
    first: a.date,
    last: b.date,
    firstValue: a.value,
    lastValue: b.value,
    change,
    days,
    perWeek: days >= minDays ? change / (days / 7) : null,
  };
}

/**
 * Whether a goal is drawn on the chart: within one spread of the readings (at least 1 unit), so a
 * far-away goal never flattens the line. Off the chart it is named instead.
 */
export function goalOnChart(goal: number, values: readonly number[]): boolean {
  if (!values.length) return false;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const reach = Math.max(hi - lo, 1);
  return goal >= lo - reach && goal <= hi + reach;
}

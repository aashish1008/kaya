import {
  addDays as dfAddDays,
  addMonths as dfAddMonths,
  differenceInCalendarDays,
  differenceInYears,
  format,
  getISODay,
  isValid,
  parseISO,
} from 'date-fns';

/** A local calendar date, `YYYY-MM-DD`. Never a UTC instant. */
export type LocalDate = string & { readonly __brand: 'LocalDate' };

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export const WEEKDAY_KEYS: readonly WeekdayKey[] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
];

const PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Validates and brands a `YYYY-MM-DD` string. Throws on impossible dates like 2026-02-30. */
export function localDate(value: string): LocalDate {
  if (!PATTERN.test(value)) throw new RangeError(`Not a YYYY-MM-DD date: ${value}`);
  const parsed = parseISO(value);
  if (!isValid(parsed) || format(parsed, 'yyyy-MM-dd') !== value) {
    throw new RangeError(`Not a real calendar date: ${value}`);
  }
  return value as LocalDate;
}

export function isLocalDate(value: string): value is LocalDate {
  try {
    localDate(value);
    return true;
  } catch {
    return false;
  }
}

/** Calendar maths runs on local midnight, so DST changes never shift a day. */
function toDate(d: LocalDate): Date {
  return parseISO(d);
}

function fromDate(d: Date): LocalDate {
  return format(d, 'yyyy-MM-dd') as LocalDate;
}

export function addDays(d: LocalDate, days: number): LocalDate {
  return fromDate(dfAddDays(toDate(d), days));
}

/** Calendar months later (negative: earlier); the day clamps to the month's length (31/03 − 1 → 28/02). */
export function addMonths(d: LocalDate, months: number): LocalDate {
  return fromDate(dfAddMonths(toDate(d), months));
}

/** Whole calendar days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return differenceInCalendarDays(toDate(to), toDate(from));
}

export function isoWeekday(d: LocalDate): IsoWeekday {
  return getISODay(toDate(d)) as IsoWeekday;
}

export function weekdayKey(d: LocalDate): WeekdayKey {
  return WEEKDAY_KEYS[isoWeekday(d) - 1] as WeekdayKey;
}

/** The Monday on or before `d` (weeks start on Monday). */
export function startOfWeekMonday(d: LocalDate): LocalDate {
  return addDays(d, 1 - isoWeekday(d));
}

/** Completed years of age on date `on`. */
export function ageOn(birthDate: LocalDate, on: LocalDate): number {
  return differenceInYears(toDate(on), toDate(birthDate));
}

export function compareLocalDate(a: LocalDate, b: LocalDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** `Mon 21/12/2026` */
export function formatDisplayDate(d: LocalDate): string {
  return format(toDate(d), 'EEE dd/MM/yyyy');
}

/** `21/12/2026` */
export function formatShortDate(d: LocalDate): string {
  return format(toDate(d), 'dd/MM/yyyy');
}

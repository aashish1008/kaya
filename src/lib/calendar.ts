import {
  addDays,
  compareLocalDate,
  daysBetween,
  formatShortDate,
  isoWeekday,
  startOfWeekMonday,
  weekdayKey,
  type LocalDate,
  type WeekdayKey,
} from '../domain/localDate';
import { fail, ok, type Result } from '../domain/result';
import {
  CHECKIN_MAX_WINDOW_DAYS,
  CHECKIN_MIN_LOGGED_DAYS,
  CHECKIN_SKIP_FIRST_DAYS,
  FIRST_CHECKIN_AFTER_DAYS,
} from '../domain/constants';

/** One entry of `programs.json` → `week_pattern`. */
export type WeekPatternEntry = {
  week: 'odd' | 'even' | 'every';
  label: string;
  /** Program day id per weekday; `"a|b"` = first option on weeks 1, 5, 9…, second on 3, 7, 11…; `"rest"` = rest day. */
  schedule: Record<WeekdayKey, string>;
};

export type WeekPattern = readonly WeekPatternEntry[];

/** A session moved to another day (only within the same week, RELIABILITY.md §1). */
export type SessionMove = { from: LocalDate; to: LocalDate; dayId: string };

export type ScheduledDay =
  | { kind: 'before_start'; startsOn: LocalDate }
  | { kind: 'rest'; weekIndex: number; weekLabel: string }
  | { kind: 'moved_away'; weekIndex: number; weekLabel: string; movedTo: LocalDate }
  | {
      kind: 'session';
      weekIndex: number;
      weekLabel: string;
      dayId: string;
      movedFrom: LocalDate | null;
    };

export const REST = 'rest';

/** Default program start: today if it is Monday, otherwise the coming Monday. */
export function defaultProgramStart(today: LocalDate): LocalDate {
  const iso = isoWeekday(today);
  return iso === 1 ? today : addDays(today, 8 - iso);
}

/** 1-based program week of `date`; 0 or less before the program starts. */
export function weekIndex(programStart: LocalDate, date: LocalDate): number {
  return Math.floor(daysBetween(programStart, date) / 7) + 1;
}

/** First day (Monday) of program week `index`. */
export function weekStart(programStart: LocalDate, index: number): LocalDate {
  return addDays(programStart, (index - 1) * 7);
}

export function patternFor(pattern: WeekPattern, index: number): WeekPatternEntry {
  const parity = index % 2 === 1 ? 'odd' : 'even';
  const entry = pattern.find((p) => p.week === parity) ?? pattern.find((p) => p.week === 'every');
  if (!entry) throw new Error(`week_pattern has no entry for ${parity} weeks`);
  return entry;
}

/**
 * Pick the option of an `"a|b"` slot. Odd (full-body) weeks alternate A-B-A / B-A-B
 * by `ceil(weekIndex / 2)`: odd → first option (weeks 1, 5, 9…), even → second (3, 7, 11…).
 */
export function resolveSlot(slot: string, index: number): string {
  const options = slot.split('|');
  if (options.length === 1) return slot;
  const pick = Math.ceil(index / 2) % 2 === 1 ? 0 : 1;
  return options[pick] ?? options[0] ?? slot;
}

/** The planned session for a date, honouring moved sessions (the moved instance wins). */
export function sessionForDate(
  pattern: WeekPattern,
  programStart: LocalDate,
  date: LocalDate,
  moves: readonly SessionMove[] = [],
): ScheduledDay {
  const index = weekIndex(programStart, date);
  if (index < 1) return { kind: 'before_start', startsOn: programStart };
  const entry = patternFor(pattern, index);

  const movedHere = moves.find((m) => m.to === date);
  if (movedHere) {
    return {
      kind: 'session',
      weekIndex: index,
      weekLabel: entry.label,
      dayId: movedHere.dayId,
      movedFrom: movedHere.from,
    };
  }
  const movedAway = moves.find((m) => m.from === date);
  if (movedAway) {
    return { kind: 'moved_away', weekIndex: index, weekLabel: entry.label, movedTo: movedAway.to };
  }

  const dayId = resolveSlot(entry.schedule[weekdayKey(date)], index);
  if (dayId === REST) return { kind: 'rest', weekIndex: index, weekLabel: entry.label };
  return { kind: 'session', weekIndex: index, weekLabel: entry.label, dayId, movedFrom: null };
}

/** The 7 days (Mon–Sun) of the program week containing `date`. */
export function weekDates(programStart: LocalDate, date: LocalDate): LocalDate[] {
  const start = weekStart(programStart, weekIndex(programStart, date));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/**
 * A missed session may move only to the Sunday of the same week, and only if that
 * Sunday is free, not in the past, and the session is not already done.
 */
export function canMoveToSunday(
  programStart: LocalDate,
  from: LocalDate,
  today: LocalDate,
  sundayIsFree: boolean,
): Result<LocalDate> {
  const sunday = addDays(startOfWeekMonday(from), 6);
  if (weekIndex(programStart, from) < 1) return fail('Program has not started yet');
  if (from === sunday) return fail('Already on Sunday');
  if (compareLocalDate(today, sunday) > 0) return fail('That week is over');
  if (!sundayIsFree) return fail('Sunday already has a session');
  return ok(sunday);
}

/** `checkinWeekday`: 0 = Sunday … 6 = Saturday (DATA_MODEL `profile.checkin_weekday`). */
export function isCheckinDay(date: LocalDate, checkinWeekday: number): boolean {
  return isoWeekday(date) % 7 === checkinWeekday;
}

/** The most recent check-in day on or before `today`. */
export function lastCheckinDay(today: LocalDate, checkinWeekday: number): LocalDate {
  const back = ((((isoWeekday(today) % 7) - checkinWeekday) % 7) + 7) % 7;
  return addDays(today, -back);
}

/**
 * Check-in due on open: the latest check-in day that has passed (or is today), at least
 * two full program weeks after the start, with no saved check-in yet. Shown once.
 */
export function dueCheckin(
  programStart: LocalDate,
  today: LocalDate,
  checkinWeekday: number,
  lastDoneFor: LocalDate | null,
): LocalDate | null {
  const day = lastCheckinDay(today, checkinWeekday);
  // §6 compares two weeks, so the first check-in waits until two full weeks are done.
  if (daysBetween(programStart, day) < FIRST_CHECKIN_AFTER_DAYS) return null;
  if (lastDoneFor && compareLocalDate(lastDoneFor, day) >= 0) return null;
  return day;
}

/**
 * The program weeks a check-in on `checkinDate` reviews: the week it closes and the one
 * before (§6 compares the last 2 weeks). Sun 03/01/2027 with start Mon 14/12/2026 → [2, 3].
 */
export function checkinReview(programStart: LocalDate, checkinDate: LocalDate): number[] {
  const w = weekIndex(programStart, checkinDate);
  return [w - 1, w].filter((n) => n >= 1);
}

/**
 * Adaptive-TDEE window for a check-in on `checkinDate` (§5).
 * - Intake: complete days only, `from`…`to` = up to 28 days ending the day before the
 *   check-in (the check-in day's food log is still in progress).
 * - Weight: trend on the morning of `from` → trend on the check-in morning, which is
 *   exactly the change those intake days explain.
 * - Skips program week 1 (early water and glycogen shifts). Needs ≥ 14 days.
 */
export type TdeeWindow = {
  from: LocalDate;
  to: LocalDate;
  days: number;
  trendFrom: LocalDate;
  trendTo: LocalDate;
};

export function tdeeWindow(programStart: LocalDate, checkinDate: LocalDate): Result<TdeeWindow> {
  const earliest = addDays(programStart, CHECKIN_SKIP_FIRST_DAYS);
  const capped = addDays(checkinDate, -CHECKIN_MAX_WINDOW_DAYS);
  const from = compareLocalDate(capped, earliest) > 0 ? capped : earliest;
  const days = daysBetween(from, checkinDate);
  if (days < CHECKIN_MIN_LOGGED_DAYS) {
    const firstOn = addDays(earliest, CHECKIN_MIN_LOGGED_DAYS);
    return fail(
      `Maintenance updates from your logs once ${CHECKIN_MIN_LOGGED_DAYS} full days after week 1 are logged (from ${formatShortDate(firstOn)} on)`,
    );
  }
  return ok({ from, to: addDays(checkinDate, -1), days, trendFrom: from, trendTo: checkinDate });
}

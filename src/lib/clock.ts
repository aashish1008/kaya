import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { addDays, type LocalDate } from '../domain/localDate';

/**
 * The only place in the app allowed to read the current time
 * (RELIABILITY.md §1; ESLint bans `new Date()` and `Date.now()` elsewhere).
 */
export interface Clock {
  /** Epoch milliseconds. */
  nowMs(): number;
  /** IANA time zone of the device, e.g. `Asia/Kolkata`. */
  timeZone(): string;
}

export const systemClock: Clock = {
  nowMs: () => Date.now(),
  timeZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
};

let current: Clock = systemClock;

/** Tests (and only tests) swap the clock. */
export function setClock(clock: Clock): void {
  current = clock;
}

export function resetClock(): void {
  current = systemClock;
}

/** A clock frozen at a local wall time in `timeZone`, e.g. `fixedClock('2026-12-21T07:00', 'Asia/Kolkata')`. */
export function fixedClock(localDateTime: string, timeZone: string): Clock {
  const ms = fromZonedTime(localDateTime, timeZone).getTime();
  return { nowMs: () => ms, timeZone: () => timeZone };
}

export function nowMs(): number {
  return current.nowMs();
}

export function now(): Date {
  return new Date(current.nowMs());
}

export function timeZone(): string {
  return current.timeZone();
}

/** Today's local calendar date in the device's time zone. */
export function today(): LocalDate {
  return localDateOf(current.nowMs(), current.timeZone());
}

/** The local calendar date of a moment in a zone (e.g. a workout's start day). */
export function localDateOf(epochMs: number, zone: string): LocalDate {
  return formatInTimeZone(epochMs, zone, 'yyyy-MM-dd') as LocalDate;
}

/** `07:05` (24-hour) for a moment in a zone. */
export function formatTime(epochMs: number, zone: string): string {
  return formatInTimeZone(epochMs, zone, 'HH:mm');
}

/** Milliseconds from `epochMs` until the next local midnight in `zone` (for the Today rollover timer). */
export function msUntilNextLocalMidnight(epochMs: number, zone: string): number {
  const tomorrow = addDays(localDateOf(epochMs, zone), 1);
  return fromZonedTime(`${tomorrow}T00:00:00`, zone).getTime() - epochMs;
}

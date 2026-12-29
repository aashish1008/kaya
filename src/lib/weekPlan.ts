import {
  addDays,
  compareLocalDate,
  formatShortDate,
  isoWeekday,
  weekdayKey,
  type LocalDate,
  type WeekdayKey,
} from '../domain/localDate';
import {
  REST,
  patternFor,
  resolveSlot,
  weekIndex,
  weekStart,
  type SessionMove,
  type WeekPattern,
} from './calendar';

export type DayStatus = 'done' | 'today' | 'upcoming' | 'missed' | 'moved' | 'skipped' | 'rest';

export type PlanDay = {
  date: LocalDate;
  weekday: WeekdayKey;
  /** Program day planned for this date (after moves), or null on rest days. */
  dayId: string | null;
  status: DayStatus;
  /** Set when this day's session was moved away (to Sunday). */
  movedTo: LocalDate | null;
  /** Set when a session was moved onto this day. */
  movedFrom: LocalDate | null;
  /** Set when this day's workout was swapped with another day of the week (v1.2.0). */
  swappedWith: LocalDate | null;
};

export type PlanWeek = {
  index: number;
  label: string;
  from: LocalDate;
  to: LocalDate;
  days: PlanDay[];
};

export type Override = {
  date: LocalDate;
  kind: 'moved' | 'skipped' | 'swapped';
  /** For 'swapped': the workout now on this date. */
  program_day_id: string;
  to_date: LocalDate | null;
};

/** A finished session counts as done for its program day on its date. */
export type DoneSession = {
  date: LocalDate;
  program_day_id: string | null;
  ended_at: number | null;
};

/**
 * The 7 days of program week `index` with each day's session and status.
 * Missed = a past day whose session was neither done, moved nor skipped (never silently done).
 */
export function planWeek(input: {
  pattern: WeekPattern;
  programStart: LocalDate;
  index: number;
  today: LocalDate;
  sessions: readonly DoneSession[];
  overrides: readonly Override[];
}): PlanWeek {
  const { pattern, programStart, index, today } = input;
  const entry = patternFor(pattern, index);
  const from = weekStart(programStart, index);
  const done = new Set(
    input.sessions
      .filter((s) => s.ended_at != null && s.program_day_id)
      .map((s) => `${s.date}|${s.program_day_id}`),
  );
  const moves = input.overrides.filter((o) => o.kind === 'moved');

  const days = Array.from({ length: 7 }, (_, i): PlanDay => {
    const date = addDays(from, i);
    const weekday = weekdayKey(date);
    const plannedId = resolveSlot(entry.schedule[weekday], index);
    const own = input.overrides.find((o) => o.date === date);
    const incoming = moves.find((m) => m.to_date === date);

    if (incoming) {
      return {
        date,
        weekday,
        dayId: incoming.program_day_id,
        status: statusFor(date, today, done.has(`${date}|${incoming.program_day_id}`)),
        movedTo: null,
        movedFrom: incoming.date,
        swappedWith: null,
      };
    }
    if (plannedId === REST) {
      return {
        date,
        weekday,
        dayId: null,
        status: 'rest',
        movedTo: null,
        movedFrom: null,
        swappedWith: null,
      };
    }
    if (own?.kind === 'moved') {
      return {
        date,
        weekday,
        dayId: plannedId,
        status: 'moved',
        movedTo: own.to_date,
        movedFrom: null,
        swappedWith: null,
      };
    }
    if (own?.kind === 'swapped') {
      return {
        date,
        weekday,
        dayId: own.program_day_id,
        status: statusFor(date, today, done.has(`${date}|${own.program_day_id}`)),
        movedTo: null,
        movedFrom: null,
        swappedWith: own.to_date,
      };
    }
    if (own?.kind === 'skipped') {
      return {
        date,
        weekday,
        dayId: plannedId,
        status: 'skipped',
        movedTo: null,
        movedFrom: null,
        swappedWith: null,
      };
    }
    return {
      date,
      weekday,
      dayId: plannedId,
      status: statusFor(date, today, done.has(`${date}|${plannedId}`)),
      movedTo: null,
      movedFrom: null,
      swappedWith: null,
    };
  });

  return { index, label: entry.label, from, to: addDays(from, 6), days };
}

function statusFor(date: LocalDate, today: LocalDate, isDone: boolean): DayStatus {
  if (isDone) return 'done';
  const c = compareLocalDate(date, today);
  return c === 0 ? 'today' : c < 0 ? 'missed' : 'upcoming';
}

const OPEN: readonly DayStatus[] = ['today', 'upcoming', 'missed'];
/** Can take part in a swap: a planned workout, not done, skipped, moved or already swapped. */
const swappable = (d: PlanDay) =>
  d.dayId != null && OPEN.includes(d.status) && !d.swappedWith && !d.movedFrom && !d.movedTo;

/**
 * Days of the week this day's workout can swap with (v1.2.0): this week only, done never,
 * missed yes, but two missed days don't swap with each other (nothing would change).
 */
export function swapOptions(week: PlanWeek, day: PlanDay, today: LocalDate): PlanDay[] {
  if (compareLocalDate(today, week.from) < 0 || compareLocalDate(today, week.to) > 0) return [];
  if (!swappable(day)) return [];
  return week.days.filter(
    (d) =>
      d.date !== day.date &&
      d.dayId !== day.dayId &&
      swappable(d) &&
      !(day.status === 'missed' && d.status === 'missed'),
  );
}

/** A swap can be undone while neither of its two workouts is done. */
export function canUndoSwap(week: PlanWeek, day: PlanDay): boolean {
  if (!day.swappedWith || day.status === 'done') return false;
  const partner = week.days.find((d) => d.date === day.swappedWith);
  return partner?.status !== 'done';
}

/** Moves in the shape calendar.sessionForDate expects. */
export function toSessionMoves(overrides: readonly Override[]): SessionMove[] {
  return overrides
    .filter((o) => o.kind === 'moved' && o.to_date)
    .map((o) => ({ from: o.date, to: o.to_date as LocalDate, dayId: o.program_day_id }));
}

/**
 * Can this day's session move to Sunday of the same week? Only a planned, not-done session,
 * on a weekday, when Sunday is free and not already past.
 */
export function sundayFor(week: PlanWeek, day: PlanDay, today: LocalDate): LocalDate | null {
  const sunday = week.to;
  if (day.swappedWith) return null; // undo the swap first
  if (day.dayId == null || day.date === sunday || isoWeekday(day.date) === 7) return null;
  if (!['today', 'upcoming', 'missed'].includes(day.status)) return null;
  if (compareLocalDate(today, sunday) > 0) return null;
  const sundayDay = week.days[6];
  if (sundayDay?.dayId != null) return null;
  return sunday;
}

/** "21–27/12/2026" (or "28/12/2026–03/01/2027" across months). */
export function weekRangeLabel(from: LocalDate, to: LocalDate): string {
  const f = formatShortDate(from);
  const t = formatShortDate(to);
  return f.slice(3) === t.slice(3) ? `${f.slice(0, 2)}–${t}` : `${f}–${t}`;
}

/** Program week containing `date` (≥ 1). */
export function currentWeekIndex(programStart: LocalDate, date: LocalDate): number {
  return Math.max(1, weekIndex(programStart, date));
}

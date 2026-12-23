import { localDate as d } from '../domain/localDate';
import {
  canMoveToSunday,
  checkinReview,
  defaultProgramStart,
  dueCheckin,
  isCheckinDay,
  sessionForDate,
  tdeeWindow,
  weekDates,
  weekIndex,
} from './calendar';
import { fixedClock, resetClock, setClock, today } from './clock';
import { seedPrograms, weekPatternOf } from './programs';

const programs = seedPrograms();
const pattern = weekPatternOf(programs, 'beginner_alt');
const dayName = (id: string) =>
  programs.find((p) => p.id === 'beginner_alt')?.days.find((x) => x.id === id)?.name;

const START = d('2026-12-14'); // Mon 14/12/2026 (mockup program start)
const SUNDAY = 0;

afterEach(() => resetClock());

function sessionName(date: string) {
  const s = sessionForDate(pattern, START, d(date));
  return s.kind === 'session' ? dayName(s.dayId) : s.kind;
}

describe('program weeks from the real start date', () => {
  it('Mon 21/12/2026 07:00 Asia/Kolkata → week 2, split week, Chest + Triceps', () => {
    setClock(fixedClock('2026-12-21T07:00', 'Asia/Kolkata'));
    const s = sessionForDate(pattern, START, today());
    expect(s).toMatchObject({ kind: 'session', weekIndex: 2, weekLabel: 'Split week' });
    expect(sessionName(today())).toBe('Chest + Triceps');
  });

  it('Sun 20/12/2026 → week 1 rest day', () => {
    expect(sessionForDate(pattern, START, d('2026-12-20'))).toMatchObject({
      kind: 'rest',
      weekIndex: 1,
    });
  });

  it('Mon 04/01/2027 → week 4 (split)', () => {
    expect(weekIndex(START, d('2027-01-04'))).toBe(4);
    expect(sessionForDate(pattern, START, d('2027-01-04'))).toMatchObject({
      weekLabel: 'Split week',
    });
  });

  it('alternates full-body weeks A-B-A then B-A-B', () => {
    expect([
      sessionName('2026-12-14'),
      sessionName('2026-12-16'),
      sessionName('2026-12-18'),
    ]).toEqual(['Full Body A', 'Full Body B', 'Full Body A']);
    expect([
      sessionName('2026-12-28'),
      sessionName('2026-12-30'),
      sessionName('2027-01-01'),
    ]).toEqual(['Full Body B', 'Full Body A', 'Full Body B']);
  });

  it('crosses the year boundary without shifting the plan (31/12 → 01/01)', () => {
    expect(weekIndex(START, d('2026-12-31'))).toBe(3);
    expect(weekIndex(START, d('2027-01-01'))).toBe(3);
    expect(sessionName('2026-12-31')).toBe('Cardio + core');
  });

  it('handles leap days', () => {
    const leapStart = d('2028-02-21'); // a Monday
    expect(weekIndex(leapStart, d('2028-02-29'))).toBe(2);
    expect(weekIndex(leapStart, d('2028-03-06'))).toBe(3);
    const tue = sessionForDate(pattern, leapStart, d('2028-02-29'));
    expect(tue.kind === 'session' && dayName(tue.dayId)).toBe('Back + Biceps');
  });

  it('a phone set to UTC sees the UTC calendar day', () => {
    const ms = fixedClock('2026-12-21T03:00', 'Asia/Kolkata').nowMs();
    setClock({ nowMs: () => ms, timeZone: () => 'UTC' });
    expect(today()).toBe('2026-12-20');
    expect(sessionForDate(pattern, START, today()).kind).toBe('rest');
  });

  it('is before_start before the program begins', () => {
    expect(sessionForDate(pattern, START, d('2026-12-13'))).toEqual({
      kind: 'before_start',
      startsOn: START,
    });
  });

  it('lists the 7 days Mon–Sun of the current week', () => {
    const days = weekDates(START, d('2026-12-23'));
    expect(days[0]).toBe('2026-12-21');
    expect(days[6]).toBe('2026-12-27');
  });
});

describe('default program start', () => {
  it.each([
    ['2026-12-14', '2026-12-14'], // Monday → today
    ['2026-12-15', '2026-12-21'], // Tuesday → coming Monday
    ['2026-12-20', '2026-12-21'], // Sunday → tomorrow
    ['2026-12-31', '2027-01-04'], // across the year
  ])('%s → %s', (input, expected) => {
    expect(defaultProgramStart(d(input))).toBe(expected);
  });
});

describe('moved sessions', () => {
  const move = { from: d('2026-12-23'), to: d('2026-12-27'), dayId: 'split_legs_abs' };

  it('the moved instance wins on the new day', () => {
    expect(sessionForDate(pattern, START, d('2026-12-27'), [move])).toMatchObject({
      kind: 'session',
      dayId: 'split_legs_abs',
      movedFrom: '2026-12-23',
    });
    expect(sessionForDate(pattern, START, d('2026-12-23'), [move])).toMatchObject({
      kind: 'moved_away',
      movedTo: '2026-12-27',
    });
  });

  it('only moves to the Sunday of the same week, never after it', () => {
    expect(canMoveToSunday(START, d('2026-12-23'), d('2026-12-24'), true)).toEqual({
      ok: true,
      value: '2026-12-27',
    });
    expect(canMoveToSunday(START, d('2026-12-23'), d('2026-12-28'), true).ok).toBe(false);
    expect(canMoveToSunday(START, d('2026-12-23'), d('2026-12-24'), false).ok).toBe(false);
  });
});

describe('weekly check-in', () => {
  it('Sun 03/01/2027 is a check-in day for weeks 2–3', () => {
    expect(isCheckinDay(d('2027-01-03'), SUNDAY)).toBe(true);
    expect(checkinReview(START, d('2027-01-03'))).toEqual([2, 3]);
    expect(checkinReview(START, d('2026-12-20'))).toEqual([1]);
  });

  it('calorie-needs window: complete days after week 1, needs 14', () => {
    // 21/12–02/01 is only 13 complete days (Sunday's log is still in progress).
    expect(tdeeWindow(START, d('2027-01-03'))).toEqual({
      ok: false,
      reason:
        'Maintenance updates from your logs once 14 full days after week 1 are logged (from 04/01/2027 on)',
    });
    expect(tdeeWindow(START, d('2027-01-10'))).toEqual({
      ok: true,
      value: {
        from: '2026-12-21',
        to: '2027-01-09',
        days: 20,
        trendFrom: '2026-12-21',
        trendTo: '2027-01-10',
      },
    });
  });

  it('caps the window at 28 days', () => {
    expect(tdeeWindow(START, d('2027-02-28'))).toEqual({
      ok: true,
      value: {
        from: '2027-01-31',
        to: '2027-02-27',
        days: 28,
        trendFrom: '2027-01-31',
        trendTo: '2027-02-28',
      },
    });
  });

  it('a missed check-in shows on next open, once', () => {
    expect(dueCheckin(START, d('2027-01-05'), SUNDAY, null)).toBe('2027-01-03');
    expect(dueCheckin(START, d('2027-01-05'), SUNDAY, d('2027-01-03'))).toBeNull();
    expect(dueCheckin(START, d('2026-12-10'), SUNDAY, null)).toBeNull();
  });

  it('the first check-in comes after two full program weeks (§6 compares 2 weeks)', () => {
    // Start Mon 14/12/2026: Sun 20/12 closes week 1 only, so no check-in yet.
    expect(dueCheckin(START, d('2026-12-21'), SUNDAY, null)).toBeNull();
    expect(dueCheckin(START, d('2026-12-27'), SUNDAY, null)).toBe('2026-12-27');
  });

  it('supports another check-in weekday', () => {
    const SATURDAY = 6;
    expect(isCheckinDay(d('2027-01-02'), SATURDAY)).toBe(true);
    expect(dueCheckin(START, d('2027-01-04'), SATURDAY, null)).toBe('2027-01-02');
  });
});

import {
  fixedClock,
  formatTime,
  localDateOf,
  msUntilNextLocalMidnight,
  nowMs,
  resetClock,
  setClock,
  timeZone,
  today,
} from './clock';

afterEach(() => resetClock());

const HOUR = 3_600_000;

describe('clock', () => {
  it('reads time only from the injected clock', () => {
    setClock(fixedClock('2026-12-21T07:00', 'Asia/Kolkata'));
    expect(today()).toBe('2026-12-21');
    expect(timeZone()).toBe('Asia/Kolkata');
    expect(formatTime(nowMs(), 'Asia/Kolkata')).toBe('07:00');
  });

  it('uses the local calendar day, not the UTC day', () => {
    // 03:00 in Kolkata is still 20/12 21:30 in UTC.
    const kolkata = fixedClock('2026-12-21T03:00', 'Asia/Kolkata');
    setClock(kolkata);
    expect(today()).toBe('2026-12-21');
    setClock({ nowMs: kolkata.nowMs, timeZone: () => 'UTC' });
    expect(today()).toBe('2026-12-20');
  });

  it('dates a moment in the zone it was recorded in', () => {
    const ms = fixedClock('2026-12-31T23:50', 'Asia/Kolkata').nowMs();
    expect(localDateOf(ms, 'Asia/Kolkata')).toBe('2026-12-31');
    expect(localDateOf(ms, 'Asia/Tokyo')).toBe('2027-01-01');
  });

  it('counts down to the next local midnight', () => {
    const ms = fixedClock('2026-12-21T23:30', 'Asia/Kolkata').nowMs();
    expect(msUntilNextLocalMidnight(ms, 'Asia/Kolkata')).toBe(HOUR / 2);
  });

  it('handles a 23-hour day across a DST change', () => {
    // Clocks go forward in London at 01:00 on Sun 28/03/2027.
    const ms = fixedClock('2027-03-28T00:30', 'Europe/London').nowMs();
    expect(msUntilNextLocalMidnight(ms, 'Europe/London')).toBe(22.5 * HOUR);
  });

  it('rolls over the year at local midnight', () => {
    setClock(fixedClock('2026-12-31T23:59', 'Asia/Kolkata'));
    expect(today()).toBe('2026-12-31');
    setClock(fixedClock('2027-01-01T00:00', 'Asia/Kolkata'));
    expect(today()).toBe('2027-01-01');
  });
});

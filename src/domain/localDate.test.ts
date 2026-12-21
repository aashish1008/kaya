import {
  addDays,
  ageOn,
  daysBetween,
  formatDisplayDate,
  isLocalDate,
  localDate as d,
  startOfWeekMonday,
  weekdayKey,
} from './localDate';

describe('localDate', () => {
  it('rejects impossible dates', () => {
    expect(isLocalDate('2026-02-30')).toBe(false);
    expect(isLocalDate('2027-02-29')).toBe(false);
    expect(isLocalDate('2028-02-29')).toBe(true);
    expect(isLocalDate('21/12/2026')).toBe(false);
  });

  it('adds days across months, years and leap days', () => {
    expect(addDays(d('2026-12-31'), 1)).toBe('2027-01-01');
    expect(addDays(d('2028-02-28'), 1)).toBe('2028-02-29');
    expect(addDays(d('2027-02-28'), 1)).toBe('2027-03-01');
    expect(addDays(d('2027-01-01'), -1)).toBe('2026-12-31');
  });

  it('counts calendar days', () => {
    expect(daysBetween(d('2026-12-14'), d('2027-01-03'))).toBe(20);
    expect(daysBetween(d('2027-01-03'), d('2026-12-14'))).toBe(-20);
  });

  it('knows weekdays and the Monday week start', () => {
    expect(weekdayKey(d('2026-12-21'))).toBe('mon');
    expect(weekdayKey(d('2026-12-20'))).toBe('sun');
    expect(startOfWeekMonday(d('2026-12-20'))).toBe('2026-12-14');
  });

  it('formats as weekday DD/MM/YYYY', () => {
    expect(formatDisplayDate(d('2026-12-21'))).toBe('Mon 21/12/2026');
  });

  it('computes age in completed years', () => {
    expect(ageOn(d('1996-12-22'), d('2026-12-21'))).toBe(29);
    expect(ageOn(d('1996-12-21'), d('2026-12-21'))).toBe(30);
  });
});

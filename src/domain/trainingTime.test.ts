import { isLateSession, isTrainingTime, slotOf, SLOT_TIME } from './trainingTime';

describe('training time', () => {
  it('morning, afternoon and evening map to a usual start time', () => {
    expect(SLOT_TIME).toEqual({ morning: '07:00', afternoon: '13:00', evening: '19:00' });
  });

  it('a time falls in a part of the day', () => {
    expect(slotOf('06:15')).toBe('morning');
    expect(slotOf('11:59')).toBe('morning');
    expect(slotOf('12:00')).toBe('afternoon');
    expect(slotOf('16:59')).toBe('afternoon');
    expect(slotOf('17:00')).toBe('evening');
    expect(slotOf('19:30')).toBe('evening');
  });

  it('a late session starts at 15:00 or later', () => {
    expect(isLateSession('14:59')).toBe(false);
    expect(isLateSession('15:00')).toBe(true);
    expect(isLateSession('19:00')).toBe(true);
  });

  it('only 24-hour HH:MM times are valid', () => {
    expect(isTrainingTime('19:00')).toBe(true);
    expect(isTrainingTime('7:00')).toBe(false);
    expect(isTrainingTime('24:00')).toBe(false);
    expect(isTrainingTime('19:60')).toBe(false);
    expect(isTrainingTime(null)).toBe(false);
  });
});

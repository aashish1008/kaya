import { stepBaseline, stepTarget } from './steps';
import { habitProgress, weekQualifies, weeklyStreak, type StreakWeek } from './streaks';

const Q: StreakWeek = { planned: 6, done: 6, daysLogged: 7 };
const F: StreakWeek = { planned: 6, done: 2, daysLogged: 3 };

describe('weekly streak (§15)', () => {
  it('a week counts with sessions ≥ planned − 1 and ≥ 5 days logged', () => {
    expect(weekQualifies({ planned: 6, done: 5, daysLogged: 5 })).toBe(true);
    expect(weekQualifies({ planned: 6, done: 4, daysLogged: 7 })).toBe(false);
    expect(weekQualifies({ planned: 6, done: 6, daysLogged: 4 })).toBe(false);
  });

  it('one failed week is covered by an automatic freeze', () => {
    expect(weeklyStreak([Q, Q, F, Q])).toEqual({
      weeks: 3,
      frozenWeeks: 1,
      freezeAvailable: false,
    });
  });

  it('at most one freeze per 4 weeks; a second miss resets', () => {
    expect(weeklyStreak([Q, F, F]).weeks).toBe(0);
    expect(weeklyStreak([Q, F, Q, Q, Q, F, Q])).toEqual({
      weeks: 5,
      frozenWeeks: 2,
      freezeAvailable: false,
    });
  });

  it('the freeze comes back after 4 weeks', () => {
    expect(weeklyStreak([Q, F, Q, Q, Q]).freezeAvailable).toBe(true);
  });

  it('nothing to freeze before a streak exists', () => {
    expect(weeklyStreak([F, Q])).toEqual({ weeks: 1, frozenWeeks: 0, freezeAvailable: true });
    expect(weeklyStreak([])).toEqual({ weeks: 0, frozenWeeks: 0, freezeAvailable: true });
  });

  it('habit ring counts total days out of 66', () => {
    expect(habitProgress(33)).toEqual({ days: 33, of: 66, fraction: 0.5 });
    expect(habitProgress(80).days).toBe(66);
    expect(habitProgress(-1).days).toBe(0);
  });
});

describe('steps (§16)', () => {
  it('baseline from the first 7 days with steps (≥ 3 needed)', () => {
    expect(stepBaseline([5000, 6000, null, 7000, 0])).toEqual({ ok: true, value: 6000 });
    expect(stepBaseline([5000, null]).ok).toBe(false);
  });

  it('+1,000 a week up to 8,000; never below the baseline; max 10,000', () => {
    expect(stepTarget(6000, 0)).toBe(6000);
    expect(stepTarget(6000, 1)).toBe(7000);
    expect(stepTarget(6000, 5)).toBe(8000);
    expect(stepTarget(9000, 3)).toBe(9000);
    expect(stepTarget(6000, 5, 10000)).toBe(10000);
    expect(stepTarget(6000, 9, 12000)).toBe(10000);
  });
});

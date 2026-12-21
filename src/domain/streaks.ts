import {
  HABIT_DAYS,
  STREAK_FREEZE_EVERY_WEEKS,
  STREAK_MIN_LOGGED_DAYS,
  STREAK_SESSIONS_SLACK,
} from './constants';

/** One completed program week (the current, unfinished week is not passed in). */
export type StreakWeek = { planned: number; done: number; daysLogged: number };

/** §15: a week counts when sessions done ≥ planned − 1 and food was logged on ≥ 5 days. */
export function weekQualifies(w: StreakWeek): boolean {
  return w.done >= w.planned - STREAK_SESSIONS_SLACK && w.daysLogged >= STREAK_MIN_LOGGED_DAYS;
}

export type Streak = {
  /** Qualifying weeks in the current streak (frozen weeks keep it alive but do not add). */
  weeks: number;
  /** Weeks of the current streak covered by a freeze. */
  frozenWeeks: number;
  /** Whether a freeze is available for the next missed week. */
  freezeAvailable: boolean;
};

/**
 * §15 lenient weekly streak, oldest week first. Days never break it; a failed week is covered
 * by an automatic freeze if none was used in the previous 3 weeks (one per 4 weeks), otherwise
 * the streak starts again from 0. Missing once does not undo a habit (Lally et al. 2010).
 */
export function weeklyStreak(weeks: readonly StreakWeek[]): Streak {
  let count = 0;
  let frozen = 0;
  let lastFreezeAt = -Infinity;
  weeks.forEach((w, i) => {
    if (weekQualifies(w)) {
      count += 1;
      return;
    }
    const freezeFree = i - lastFreezeAt >= STREAK_FREEZE_EVERY_WEEKS;
    if (count > 0 && freezeFree) {
      lastFreezeAt = i;
      frozen += 1;
      return;
    }
    count = 0;
    frozen = 0;
  });
  return {
    weeks: count,
    frozenWeeks: count === 0 ? 0 : frozen,
    freezeAvailable: weeks.length - lastFreezeAt >= STREAK_FREEZE_EVERY_WEEKS,
  };
}

/**
 * Habit ring: days the habit was done (in total, not in a row) out of 66.
 * Misses don't reset progress toward automaticity (Lally et al. 2010).
 */
export function habitProgress(daysDone: number): { days: number; of: number; fraction: number } {
  const days = Math.max(0, Math.min(HABIT_DAYS, Math.floor(daysDone)));
  return { days, of: HABIT_DAYS, fraction: days / HABIT_DAYS };
}

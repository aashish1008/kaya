import type { Level } from './progression';
import { plannedVolume } from './prescription';
import { volumeBand, type ExerciseMuscles, type Muscle } from './volume';

/** §17: work set time (lifting) and warm-up time used by the session estimate. */
export const SET_WORK_SEC = 45;
export const WARMUP_SEC = 300;
/** Grow a day only if it is at least this far under the budget. */
export const GROW_GAP_SEC = 600;
export const MAX_SETS_PER_EXERCISE = 5;

export type FitItem = {
  key: string;
  sets: number;
  rest_sec: number;
  mechanic: 'compound' | 'isolation';
  muscles: ExerciseMuscles;
};

/** A program day in the week. `fixed` = the user's own version: never changed, but counted. */
export type FitDay = { dayId: string; times: number; fixed: boolean; items: FitItem[] };

/** Session length: 5 min warm-up + every work set × (45 s lifting + its rest). */
export function sessionSeconds(items: readonly { sets: number; rest_sec: number }[]): number {
  return items.reduce((t, i) => t + i.sets * (SET_WORK_SEC + i.rest_sec), WARMUP_SEC);
}

const ARMS: readonly Muscle[] = ['biceps', 'triceps', 'forearms'];

/** Trim order: abs, then arm isolation, then other isolation, then compounds. */
function trimRank(i: FitItem): number {
  if (i.muscles.primary === 'abs') return 0;
  if (i.mechanic === 'isolation') return ARMS.includes(i.muscles.primary) ? 1 : 2;
  return 3;
}

/**
 * §17: fit each suggested day to the workout length. Over budget: remove one set at a time
 * (abs → arm isolation → other isolation → later compounds, last in the day first), never the
 * day's first compound, never below 1 set, never taking a muscle under its §11 band minimum.
 * At least 10 min under budget: add one set at a time to the exercise whose main muscle is
 * furthest below the middle of its band, within the band maximum and 5 sets per exercise.
 * Returns the new set counts for every non-fixed day.
 */
export function fitWeek(
  days: readonly FitDay[],
  budgetMin: number,
  level: Level,
): Map<string, Map<string, number>> {
  const budget = budgetMin * 60;
  const work = days.map((d) => ({ ...d, items: d.items.map((i) => ({ ...i })) }));
  const week = () =>
    plannedVolume(work.flatMap((d) => d.items.map((i) => ({ ...i, times: d.times }))));
  const band = (m: Muscle) => volumeBand(level, m);
  const change = (i: FitItem, times: number, by: number) =>
    plannedVolume([{ sets: by, muscles: i.muscles, times }]);

  for (const day of work) {
    if (day.fixed) continue;
    const firstCompound = day.items.find((i) => i.mechanic === 'compound')?.key;

    // Over budget: trim.
    while (sessionSeconds(day.items) > budget) {
      const v = week();
      const candidates = day.items
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => item.sets > 1 && item.key !== firstCompound)
        .filter(({ item }) =>
          Object.entries(change(item, day.times, 1)).every(
            ([m, lost]) => (v[m as Muscle] ?? 0) - lost >= band(m as Muscle).min,
          ),
        )
        .sort((a, b) => trimRank(a.item) - trimRank(b.item) || b.idx - a.idx);
      const pick = candidates[0];
      if (!pick) break;
      pick.item.sets -= 1;
    }

    // Well under budget: grow.
    if (budget - sessionSeconds(day.items) >= GROW_GAP_SEC) {
      for (;;) {
        const v = week();
        const room = budget - sessionSeconds(day.items);
        const short = (m: Muscle) => (v[m] ?? 0) / ((band(m).min + band(m).max) / 2);
        const candidates = day.items
          .map((item, idx) => ({ item, idx }))
          .filter(({ item }) => item.sets < MAX_SETS_PER_EXERCISE)
          .filter(({ item }) => SET_WORK_SEC + item.rest_sec <= room)
          .filter(({ item }) => short(item.muscles.primary) < 1)
          .filter(({ item }) =>
            Object.entries(change(item, day.times, 1)).every(
              ([m, added]) => (v[m as Muscle] ?? 0) + added <= band(m as Muscle).max,
            ),
          )
          .sort(
            (a, b) =>
              short(a.item.muscles.primary) - short(b.item.muscles.primary) ||
              (a.item.mechanic === b.item.mechanic
                ? 0
                : a.item.mechanic === 'isolation'
                  ? -1
                  : 1) ||
              a.idx - b.idx,
          );
        const pick = candidates[0];
        if (!pick) break;
        pick.item.sets += 1;
      }
    }
  }

  return new Map(
    work
      .filter((d) => !d.fixed)
      .map((d) => [d.dayId, new Map(d.items.map((i) => [i.key, i.sets]))]),
  );
}

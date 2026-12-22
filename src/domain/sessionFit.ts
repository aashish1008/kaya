import {
  GROW_GAP_SEC,
  MAX_DIRECT_SETS_PER_SESSION,
  MAX_SETS_COMPOUND,
  MAX_SETS_ISOLATION,
  MIN_SETS_COMPOUND,
  MIN_SETS_ISOLATION,
  SECONDARY_CEILING,
  SECONDARY_FLOOR,
  SET_WORK_SEC,
  WARMUP_SEC,
} from './constants';
import type { Level } from './progression';
import { plannedVolume } from './prescription';
import { volumeBand, type ExerciseMuscles, type Muscle } from './volume';

export type FitItem = {
  key: string;
  sets: number;
  rest_sec: number;
  mechanic: 'compound' | 'isolation';
  muscles: ExerciseMuscles;
};

/**
 * A program day in the week. `fixed` = the user's own version (never changed, but counted);
 * `trimOnly` = cardio or light days (never grown).
 */
export type FitDay = {
  dayId: string;
  times: number;
  fixed: boolean;
  trimOnly?: boolean;
  items: FitItem[];
};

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
 * §17: fit suggested days to the workout length.
 * Trim (over budget): one set at a time, abs → arm isolation → other isolation → later
 * compounds (last in the day first); never the day's first compound, compounds ≥ 2 and
 * isolation ≥ 1 set, never taking the main muscle below its §11 band minimum or a helper
 * muscle below 4 sets a week.
 * Grow (only when `grow` and the day is ≥ 10 min under budget, not cardio/light days):
 * one set per day per pass across the week, compounds before isolation, to the main muscle
 * with the lowest share of its band middle; never abs; within the main muscle's band
 * maximum, 25 sets for helpers, 5 sets per compound / 4 per isolation, and the per-session
 * direct-set cap for the level.
 * Returns the set counts of every non-fixed day.
 */
export function fitWeek(
  days: readonly FitDay[],
  budgetMin: number,
  level: Level,
  opts: { grow: boolean },
): Map<string, Map<string, number>> {
  const budget = budgetMin * 60;
  const work = days.map((d) => ({ ...d, items: d.items.map((i) => ({ ...i })) }));
  const week = () =>
    plannedVolume(work.flatMap((d) => d.items.map((i) => ({ ...i, times: d.times }))));
  const band = (m: Muscle) => volumeBand(level, m);
  const share = (v: Partial<Record<Muscle, number>>, m: Muscle) =>
    (v[m] ?? 0) / ((band(m).min + band(m).max) / 2);

  // Trim.
  for (const day of work) {
    if (day.fixed) continue;
    const firstCompound = day.items.find((i) => i.mechanic === 'compound')?.key;
    while (sessionSeconds(day.items) > budget) {
      const v = week();
      const pick = day.items
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => item.key !== firstCompound)
        .filter(
          ({ item }) =>
            item.sets > (item.mechanic === 'compound' ? MIN_SETS_COMPOUND : MIN_SETS_ISOLATION),
        )
        .filter(
          ({ item }) =>
            (v[item.muscles.primary] ?? 0) - day.times >= band(item.muscles.primary).min,
        )
        .filter(({ item }) =>
          item.muscles.secondary.every((m) => (v[m] ?? 0) - 0.5 * day.times >= SECONDARY_FLOOR),
        )
        .sort((a, b) => trimRank(a.item) - trimRank(b.item) || b.idx - a.idx)[0];
      if (!pick) break;
      pick.item.sets -= 1;
    }
  }

  // Grow, round-robin across the week.
  if (opts.grow) {
    const growing = work.filter(
      (d) => !d.fixed && !d.trimOnly && budget - sessionSeconds(d.items) >= GROW_GAP_SEC,
    );
    for (let added = true; added;) {
      added = false;
      for (const day of growing) {
        const v = week();
        const room = budget - sessionSeconds(day.items);
        const direct = (m: Muscle) =>
          day.items.filter((i) => i.muscles.primary === m).reduce((t, i) => t + i.sets, 0);
        const pick = day.items
          .map((item, idx) => ({ item, idx }))
          .filter(({ item }) => item.muscles.primary !== 'abs')
          .filter(
            ({ item }) =>
              item.sets < (item.mechanic === 'compound' ? MAX_SETS_COMPOUND : MAX_SETS_ISOLATION),
          )
          .filter(({ item }) => SET_WORK_SEC + item.rest_sec <= room)
          .filter(({ item }) => share(v, item.muscles.primary) < 1)
          .filter(
            ({ item }) =>
              (v[item.muscles.primary] ?? 0) + day.times <= band(item.muscles.primary).max,
          )
          .filter(({ item }) => direct(item.muscles.primary) < MAX_DIRECT_SETS_PER_SESSION[level])
          .filter(({ item }) =>
            item.muscles.secondary.every((m) => (v[m] ?? 0) + 0.5 * day.times <= SECONDARY_CEILING),
          )
          .sort(
            (a, b) =>
              (a.item.mechanic === b.item.mechanic ? 0 : a.item.mechanic === 'compound' ? -1 : 1) ||
              share(v, a.item.muscles.primary) - share(v, b.item.muscles.primary) ||
              a.idx - b.idx,
          )[0];
        if (!pick) continue;
        pick.item.sets += 1;
        added = true;
      }
    }
  }

  return new Map(
    work
      .filter((d) => !d.fixed)
      .map((d) => [d.dayId, new Map(d.items.map((i) => [i.key, i.sets]))]),
  );
}

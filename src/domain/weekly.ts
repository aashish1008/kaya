import {
  adaptiveTdee,
  applyCheckin,
  isLogged,
  isPlateau,
  weeklyRecommendation,
  type AdaptiveTdee,
  type DayIntake,
  type HealthEvent,
  type IntakeWindow,
  type Recommendation,
  type WeekRate,
} from './checkin';
import { PLATEAU_WINDOW_DAYS } from './constants';
import { addDays, type LocalDate } from './localDate';
import type { Macros } from './macros';
import type { Result } from './result';
import { mean } from './rounding';
import { trendOn, trendSeries, type WeightEntry } from './trend';

/** The §5 window from `tdeeWindow()` (src/lib/calendar.ts), or why there is none yet. */
export type CheckinWindow = IntakeWindow & { trendFrom: LocalDate; trendTo: LocalDate };

export type CheckinBuildInput = {
  checkinDate: LocalDate;
  /** Program weeks this check-in reviews, from `checkinReview()`; the last one closes today. */
  reviewWeeks: readonly number[];
  window: Result<CheckinWindow>;
  weights: readonly WeightEntry[];
  /** One row per day with the day's logged kcal (null when nothing was logged). */
  intake: readonly DayIntake[];
  /** Waist measurements, oldest first. */
  waists: readonly { date: LocalDate; cm: number }[];
  /** Best estimated 1RM per day for each main lift. */
  lifts: readonly (readonly { date: LocalDate; e1rm: number }[])[];
  events: readonly HealthEvent[];
  targets: Macros & { kcal: number; steps: number; tdee: number };
  bmr: number;
};

export type CheckinSummary = {
  checkinDate: LocalDate;
  reviewWeeks: readonly number[];
  trendKg: number | null;
  /** Trend change over the 7 days to the check-in morning, %/week (negative = loss). */
  weekRatePct: number | null;
  /** Days with food logged in the 7 full days before the check-in, and their average. */
  daysLogged: number;
  avgKcal: number | null;
  waistCm: number | null;
  /** Latest waist minus the one before it. */
  waistChangeCm: number | null;
  tdee: Result<AdaptiveTdee>;
  maintenance: number;
  maintenanceFromLogs: boolean;
  /** Why maintenance was not updated from the logs, when it was not. */
  maintenanceNote: string | null;
  plateau: boolean;
  recommendation: Recommendation;
  kcal: number;
  macros: Macros;
  steps: number;
  deficit: number;
};

const ratePct = (from: number | null, to: number | null): number | null =>
  from != null && to != null && from > 0 ? ((to - from) / from) * 100 : null;

/** True if any lift's best e1RM after `since` beats its best on or before it. */
export function liftsUpSince(
  lifts: readonly (readonly { date: LocalDate; e1rm: number }[])[],
  since: LocalDate,
): boolean {
  return lifts.some((points) => {
    const before = points.filter((p) => p.date <= since).map((p) => p.e1rm);
    const after = points.filter((p) => p.date > since).map((p) => p.e1rm);
    return before.length > 0 && after.length > 0 && Math.max(...after) > Math.max(...before);
  });
}

/**
 * One weekly check-in from the logs (ALGORITHMS §5–7, see "Implementation decisions"):
 * - Rates: trend on the check-in morning vs 7 and 14 days before, one per reviewed week.
 * - Logging: the 7 full days before the check-in (the check-in day's log is still open).
 * - Recomposition strength test: any main lift stronger since the previous waist measurement.
 * - Maintenance: the adaptive TDEE when its window allows, else the current estimate.
 * New targets always go through `applyCheckin` (floors and the 500 kcal cap).
 */
export function buildCheckin(input: CheckinBuildInput): CheckinSummary {
  const c = input.checkinDate;
  const series = trendSeries(input.weights, c);
  const trendAt = (d: LocalDate) => (input.weights.length ? trendOn(series, d) : null);
  const trendKg = trendAt(c);
  const lastWeek = ratePct(trendAt(addDays(c, -7)), trendKg);
  const weekBefore = ratePct(trendAt(addDays(c, -14)), trendAt(addDays(c, -7)));
  const [w1, w2] = input.reviewWeeks.length === 2 ? input.reviewWeeks : [null, null];
  const weeklyRates: WeekRate[] = [];
  if (w1 != null && weekBefore != null) weeklyRates.push({ weekIndex: w1, ratePct: weekBefore });
  if (w2 != null && lastWeek != null) weeklyRates.push({ weekIndex: w2, ratePct: lastWeek });

  const inRange = (from: LocalDate, to: LocalDate) =>
    input.intake.filter((d) => d.date >= from && d.date <= to && isLogged(d));
  const week = inRange(addDays(c, -7), addDays(c, -1));
  const avgKcal = week.length ? Math.round(mean(week.map((d) => d.kcal as number))) : null;

  const waists = input.waists.filter((w) => w.date <= c);
  const last = waists.at(-1);
  const prev = waists.at(-2);
  const lastTwo = last && prev ? ([prev.cm, last.cm] as const) : null;
  const waistChangeCm = lastTwo ? Math.round((lastTwo[1] - lastTwo[0]) * 10) / 10 : null;

  let tdee: Result<AdaptiveTdee>;
  if (!input.window.ok) {
    tdee = input.window;
  } else {
    const start = trendAt(input.window.value.trendFrom);
    const end = trendAt(input.window.value.trendTo);
    tdee =
      start == null || end == null
        ? { ok: false, reason: 'Weigh in through the window so the change can be measured' }
        : adaptiveTdee({
            intake: input.intake,
            window: input.window.value,
            trendStartKg: start,
            trendEndKg: end,
            tdeePrev: input.targets.tdee,
            events: input.events,
          });
  }
  const maintenance = tdee.ok ? tdee.value.tdeeUsed : input.targets.tdee;

  const recommendation = weeklyRecommendation({
    loggedDaysThisWeek: week.length,
    weeklyRates,
    waists: lastTwo,
    mainLiftE1rmUp: prev != null && liftsUpSince(input.lifts, prev.date),
    currentDeficit: maintenance - input.targets.kcal,
  });
  const { targets } = input;
  const applied = applyCheckin({
    tdee: maintenance,
    bmr: input.bmr,
    currentKcal: targets.kcal,
    currentMacros: {
      proteinG: targets.proteinG,
      carbsG: targets.carbsG,
      fatG: targets.fatG,
      fibreG: targets.fibreG,
    },
    weightKg: trendKg ?? input.weights.at(-1)?.weightKg ?? 0,
    recommendation,
  });

  const plateauFrom = addDays(c, -PLATEAU_WINDOW_DAYS);
  const rate21 = ratePct(trendAt(plateauFrom), trendKg);
  const plateau =
    rate21 != null &&
    isPlateau({
      trend21dRatePctPerWeek: rate21 / (PLATEAU_WINDOW_DAYS / 7),
      loggingAdherence: inRange(plateauFrom, addDays(c, -1)).length / PLATEAU_WINDOW_DAYS,
      waists: lastTwo,
      events: input.events,
      date: c,
    });

  return {
    checkinDate: c,
    reviewWeeks: input.reviewWeeks,
    trendKg: trendKg == null ? null : Math.round(trendKg * 100) / 100,
    weekRatePct: lastWeek == null ? null : Math.round(lastWeek * 100) / 100,
    daysLogged: week.length,
    avgKcal,
    waistCm: last?.cm ?? null,
    waistChangeCm,
    tdee,
    maintenance,
    maintenanceFromLogs: tdee.ok,
    maintenanceNote: tdee.ok ? null : tdee.reason,
    plateau,
    recommendation: applied.recommendation,
    kcal: applied.kcal,
    macros: applied.macros,
    steps: targets.steps + applied.recommendation.stepsDelta,
    deficit: applied.deficit,
  };
}

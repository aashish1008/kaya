import {
  CHECKIN_MIN_LOGGED_DAYS,
  CONFOUNDER_DAYS,
  DEFICIT_MAX_KCAL,
  EXTRA_STEPS_PER_DAY,
  FAST_LOSS_PCT_PER_WEEK,
  IGNORE_FIRST_WEEKS,
  KCAL_PER_KG,
  KCAL_STEP,
  LEAN_BF_PCT,
  LOGGING_ADHERENCE_MIN,
  MIN_LOGGED_DAYS_PER_WEEK,
  PLATEAU_RATE_PCT,
  RECOMP_WAIST_DROP_CM,
  SLOW_LOSS_PCT_PER_WEEK,
  TARGET_RATE_LEAN_PCT,
  TARGET_RATE_PCT,
  TDEE_BLEND_PREVIOUS,
} from './constants';
import { daysBetween, type LocalDate } from './localDate';
import { fail, ok, type Result } from './result';
import { mean } from './rounding';
import {
  adjustMacros,
  applyFloors,
  kcalFromMacros,
  type CalorieTarget,
  type Macros,
} from './macros';

export type DayIntake = { date: LocalDate; kcal: number | null };
export type HealthEvent = {
  date: LocalDate;
  kind: 'creatine_start' | 'creatine_stop' | 'illness' | 'high_sodium' | 'other';
};

/** A day counts as logged when it has a positive kcal total. */
export function isLogged(day: DayIntake): boolean {
  return day.kcal != null && day.kcal > 0;
}

/** True if an event of `kinds` happened in the `CONFOUNDER_DAYS` days up to and including `date`. */
export function hasRecentEvent(
  events: readonly HealthEvent[],
  date: LocalDate,
  kinds: readonly HealthEvent['kind'][] = [
    'creatine_start',
    'creatine_stop',
    'illness',
    'high_sodium',
  ],
): boolean {
  return events.some((e) => {
    const age = daysBetween(e.date, date);
    return kinds.includes(e.kind) && age >= 0 && age < CONFOUNDER_DAYS;
  });
}

export type AdaptiveTdee = { tdeeBack: number; tdeeUsed: number; loggedDays: number; days: number };

/** The intake window from `tdeeWindow()` (src/lib/calendar.ts). */
export type IntakeWindow = { from: LocalDate; to: LocalDate; days: number };

/** Creatine started during the window or in the 14 days before it: its water gain is in the trend. */
export function creatineInWindow(events: readonly HealthEvent[], window: IntakeWindow): boolean {
  return events.some(
    (e) =>
      e.kind === 'creatine_start' &&
      daysBetween(e.date, window.from) <= CONFOUNDER_DAYS &&
      daysBetween(e.date, window.to) >= -1,
  );
}

/**
 * §5: tdeeBack = mean(logged kcal) − Δtrend × 7700 / days; tdeeUsed = ½·previous + ½·tdeeBack.
 * `days` comes from the window, not from how many rows were passed. Skipped with a reason when
 * < 14 logged days, < 80 % of the window logged, or creatine started in or just before the window
 * (RESEARCH.md: pause TDEE updates for 2 weeks after starting creatine).
 */
export function adaptiveTdee(input: {
  intake: readonly DayIntake[];
  window: IntakeWindow;
  trendStartKg: number;
  trendEndKg: number;
  tdeePrev: number;
  events?: readonly HealthEvent[];
}): Result<AdaptiveTdee> {
  const { from, to, days } = input.window;
  const logged = input.intake.filter((d) => d.date >= from && d.date <= to && isLogged(d));
  if (logged.length < CHECKIN_MIN_LOGGED_DAYS) {
    return fail(`Need ${CHECKIN_MIN_LOGGED_DAYS} days of food logs (have ${logged.length})`);
  }
  if (logged.length / days < LOGGING_ADHERENCE_MIN) {
    return fail('Log at least 80 % of days so the estimate is reliable');
  }
  if (creatineInWindow(input.events ?? [], input.window)) {
    return fail('Creatine started recently; water weight would skew the estimate, so it is paused');
  }
  const avgKcal = mean(logged.map((d) => d.kcal as number));
  const deltaKg = input.trendEndKg - input.trendStartKg;
  const tdeeBack = Math.round(avgKcal - (deltaKg * KCAL_PER_KG) / days);
  const tdeeUsed = Math.round(
    TDEE_BLEND_PREVIOUS * input.tdeePrev + (1 - TDEE_BLEND_PREVIOUS) * tdeeBack,
  );
  return ok({ tdeeBack, tdeeUsed, loggedDays: logged.length, days });
}

export type WeekRate = { weekIndex: number; ratePct: number };

export type Recommendation =
  | { kind: 'log_more'; kcalDelta: 0; stepsDelta: 0; message: string }
  | { kind: 'increase'; kcalDelta: number; stepsDelta: 0; message: string }
  | { kind: 'decrease'; kcalDelta: number; stepsDelta: 0; message: string }
  | { kind: 'add_activity'; kcalDelta: 0; stepsDelta: number; message: string }
  | { kind: 'recomposition'; kcalDelta: 0; stepsDelta: 0; message: string }
  | { kind: 'keep'; kcalDelta: 0; stepsDelta: 0; message: string };

/**
 * §6 weekly recommendation, rules applied in order.
 * `weeklyRates`: completed weeks, oldest first; ratePct negative = loss.
 * `waists`: last two waist measurements (older first), if any.
 */
export function weeklyRecommendation(input: {
  loggedDaysThisWeek: number;
  weeklyRates: readonly WeekRate[];
  waists: readonly [number, number] | null;
  mainLiftE1rmUp: boolean;
  currentDeficit: number;
}): Recommendation {
  if (input.loggedDaysThisWeek < MIN_LOGGED_DAYS_PER_WEEK) {
    return {
      kind: 'log_more',
      kcalDelta: 0,
      stepsDelta: 0,
      message: `Log food on at least ${MIN_LOGGED_DAYS_PER_WEEK} of 7 days first; no change this week.`,
    };
  }

  const lastTwo = input.weeklyRates.slice(-2);
  const twoWeeks =
    lastTwo.length === 2 &&
    (lastTwo[1] as WeekRate).weekIndex - (lastTwo[0] as WeekRate).weekIndex === 1;
  const loss = (r: WeekRate) => -r.ratePct;

  const fastTwice =
    twoWeeks &&
    lastTwo.every((r) => r.weekIndex > IGNORE_FIRST_WEEKS && loss(r) > FAST_LOSS_PCT_PER_WEEK);
  if (fastTwice) {
    return {
      kind: 'increase',
      kcalDelta: KCAL_STEP,
      stepsDelta: 0,
      message: `Losing over ${FAST_LOSS_PCT_PER_WEEK} % a week for 2 weeks: add ${KCAL_STEP} kcal to protect muscle.`,
    };
  }

  const slowTwice = twoWeeks && lastTwo.every((r) => loss(r) < SLOW_LOSS_PCT_PER_WEEK);
  if (slowTwice) {
    const waistDown =
      input.waists != null && input.waists[1] - input.waists[0] <= -RECOMP_WAIST_DROP_CM;
    if (waistDown && input.mainLiftE1rmUp) {
      return {
        kind: 'recomposition',
        kcalDelta: 0,
        stepsDelta: 0,
        message: 'Weight is flat but waist is down and strength is up: recomposition, no change.',
      };
    }
    if (input.currentDeficit + KCAL_STEP <= DEFICIT_MAX_KCAL) {
      return {
        kind: 'decrease',
        kcalDelta: -KCAL_STEP,
        stepsDelta: 0,
        message: `Loss under ${SLOW_LOSS_PCT_PER_WEEK} % a week for 2 weeks: eat ${KCAL_STEP} kcal less (from carbs and fat).`,
      };
    }
    return addActivity(`Deficit is already near ${DEFICIT_MAX_KCAL} kcal`);
  }

  return { kind: 'keep', kcalDelta: 0, stepsDelta: 0, message: 'On track: keep the same targets.' };
}

function addActivity(why: string): Recommendation {
  return {
    kind: 'add_activity',
    kcalDelta: 0,
    stepsDelta: EXTRA_STEPS_PER_DAY,
    message: `${why}: keep calories, add 1,000 steps a day or one extra 30-minute walk.`,
  };
}

export type AppliedCheckin = {
  recommendation: Recommendation;
  kcal: number;
  macros: Macros;
  deficit: number;
  floor: CalorieTarget['floor'];
};

/**
 * Apply a check-in: new TDEE + recommendation → new targets, always through the floors
 * (≥ BMR, ≥ 1,500 kcal) and the 500 kcal deficit cap (RELIABILITY §3). A −150 that a floor
 * would cancel becomes "add steps" instead.
 */
export function applyCheckin(input: {
  tdee: number;
  bmr: number;
  currentKcal: number;
  currentMacros: Macros;
  weightKg: number;
  recommendation: Recommendation;
}): AppliedCheckin {
  let rec = input.recommendation;
  let target = applyFloors(input.currentKcal + rec.kcalDelta, input.tdee, input.bmr);
  if (rec.kind === 'decrease' && target.kcal >= input.currentKcal) {
    rec = addActivity('Calories are already at the safe minimum');
    target = applyFloors(input.currentKcal, input.tdee, input.bmr);
  }
  const macros = adjustMacros(
    input.currentMacros,
    target.kcal - kcalFromMacros(input.currentMacros),
    input.weightKg,
  );
  return {
    recommendation: rec,
    kcal: target.kcal,
    macros,
    deficit: target.deficit,
    floor: target.floor,
  };
}

/** Target loss rate band in %/week; ≤ 0.5 once estimated BF < 15 %. */
export function targetRatePct(estBfPct: number | null): { min: number; max: number } {
  return estBfPct != null && estBfPct < LEAN_BF_PCT
    ? { ...TARGET_RATE_LEAN_PCT }
    : { ...TARGET_RATE_PCT };
}

/**
 * §7 plateau: 21-day trend rate |rate| < 0.1 %/week, logging ≥ 80 %, waist unchanged over the
 * last 2 measurements, and no confounding event in 14 days.
 */
export function isPlateau(input: {
  trend21dRatePctPerWeek: number;
  loggingAdherence: number;
  waists: readonly [number, number] | null;
  events: readonly HealthEvent[];
  date: LocalDate;
}): boolean {
  const waistUnchanged =
    input.waists != null && Math.abs(input.waists[1] - input.waists[0]) < RECOMP_WAIST_DROP_CM;
  return (
    Math.abs(input.trend21dRatePctPerWeek) < PLATEAU_RATE_PCT &&
    input.loggingAdherence >= LOGGING_ADHERENCE_MIN &&
    waistUnchanged &&
    !hasRecentEvent(input.events, input.date)
  );
}

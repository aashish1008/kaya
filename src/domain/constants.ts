/**
 * Every number used by src/domain, from docs/ALGORITHMS.md.
 * † = conventional, not verified against primary papers (docs/RESEARCH.md). Change here only.
 */

// §1 Energy
export const MIFFLIN_MALE = { kg: 10, cm: 6.25, age: -5, constant: 5 } as const; // †
export const KATCH = { constant: 370, perLbmKg: 21.6 } as const; // †
/** Activity multipliers for levels 1–5 (ALGORITHMS index 0–4). Default level 2 = 1.375 (desk job + 3 sessions). † */
export const ACTIVITY_MULTIPLIERS = [1.2, 1.375, 1.55, 1.725, 1.9] as const;
export const DEFAULT_ACTIVITY_LEVEL = 2;

// §2 Calorie target
export const DEFICIT_PCT_HIGH_BF = 0.2; // estimated BF > 25 %
export const DEFICIT_PCT_LOW_BF = 0.15; // estimated BF < 15 %
export const DEFICIT_PCT_DEFAULT = 0.18;
export const DEFICIT_MIN_KCAL = 300;
export const DEFICIT_MAX_KCAL = 500; // hard cap
/** RELIABILITY.md §3; NHLBI low-calorie diet range for men starts at 1,500 kcal. */
export const KCAL_FLOOR_MALE = 1500;

// §3 Macros
export const PROTEIN_G_PER_KG = 2.0;
export const PROTEIN_G_PER_KG_RANGE = [1.6, 2.2] as const;
export const PROTEIN_USE_GOAL_WEIGHT_BMI = 30;
export const FAT_KCAL_SHARE = 0.25;
export const FAT_MIN_G_PER_KG = 0.6; // †
export const FIBRE_G_AIM = 30; // †
export const MEAL_PROTEIN_MIN_G = 20;
export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

// §4 Trend
export const TREND_ALPHA = 0.1;

// §5 Adaptive TDEE
export const KCAL_PER_KG = 7700; // †
export const CHECKIN_MIN_LOGGED_DAYS = 14;
export const CHECKIN_MAX_WINDOW_DAYS = 28;
/** Week 1 is skipped: early water/glycogen shifts distort the trend. */
export const CHECKIN_SKIP_FIRST_DAYS = 7;
/** §6 compares two weeks: the first check-in is on a check-in day ≥ 13 days after the start. */
export const FIRST_CHECKIN_AFTER_DAYS = 13;
export const TDEE_BLEND_PREVIOUS = 0.5;
export const LOGGING_ADHERENCE_MIN = 0.8;
export const CONFOUNDER_DAYS = 14;

// §6 Weekly recommendation
export const MIN_LOGGED_DAYS_PER_WEEK = 6;
export const FAST_LOSS_PCT_PER_WEEK = 1.0;
export const SLOW_LOSS_PCT_PER_WEEK = 0.25;
export const IGNORE_FIRST_WEEKS = 2;
export const KCAL_STEP = 150;
export const RECOMP_WAIST_DROP_CM = 0.5;
export const EXTRA_STEPS_PER_DAY = 1000;
export const TARGET_RATE_PCT = { min: 0.5, max: 0.75 } as const;
export const TARGET_RATE_LEAN_PCT = { min: 0.25, max: 0.5 } as const; // once BF < 15 %
export const LEAN_BF_PCT = 15;
export const HIGH_BF_PCT = 25;

// §7 Plateau
export const PLATEAU_WINDOW_DAYS = 21;
export const PLATEAU_RATE_PCT = 0.1;

// §8 Body
export const WHTR_TARGET = 0.5;
export const WAIST_ALERT_CM = 90;
export const BMI_ASIAN = { overweight: 23, obese: 25, underweight: 18.5 } as const;
export const NAVY_ERROR_LABEL = '± 3–4 %, likely reads low for South Asians';

// §9 Goals
export const GOAL_RATES_PCT = [0.5, 0.75] as const;
export const FAT_GOAL_BUFFER = 1.25;
export const WEIGHT_GOAL_BUFFER = 1.1;

// §10 Progression
export const LINEAR_REPS_ABOVE_MIN = 2;
export const LINEAR_MIN_RIR = 1;
export const STALLS_TO_DOUBLE = 2;
export const MISSES_TO_DROP = 2;
export const DROP_FACTOR = 0.92;
/** RESEARCH.md: cut load 5–10 % after two misses; never more than 10 %. */
export const DROP_MAX_CUT = 0.1;
export const EPLEY_MAX_REPS = 12;

// §11 Volume (fractional sets per muscle per week)
export const VOLUME_SECONDARY_CREDIT = 0.5;
export const VOLUME_WARN_BELOW = 4;
export const VOLUME_FLAG_ABOVE = 25;

// §12 Effort, rest, warm-up
export const WARMUP_SCHEME = [
  { pct: 0.5, reps: 8 },
  { pct: 0.7, reps: 5 },
  { pct: 0.85, reps: 2 },
] as const;
export const REST_SEC = { compound: [120, 180], isolation: [60, 90] } as const;

// §13 Deload
export const DELOAD_EVERY_WEEKS = { intermediate: [5, 6], advanced: [4, 6] } as const;
export const DELOAD_LOAD_DROP = 0.1;
export const DELOAD_RIR = [3, 4] as const;

// §14 Level-up gate
export const LEVEL_MIN_WEEKS = { beginner: 12, intermediate: 40 } as const;
export const LEVEL_MIN_STALLED_LIFTS = 2;
export const LEVEL_MIN_ATTENDANCE = 0.85;
export const LEVEL_ATTENDANCE_WEEKS = 6;

// §15 Streaks & habits
export const STREAK_SESSIONS_SLACK = 1;
export const STREAK_MIN_LOGGED_DAYS = 5;
/** At most one freeze in any 4-week span, applied automatically. */
export const STREAK_FREEZE_EVERY_WEEKS = 4;
/** Lally et al. 2010: median 66 days to automaticity; missed days do not reset it. */
export const HABIT_DAYS = 66;

// §16 Steps
export const STEP_RAMP_PER_WEEK = 1000;
export const STEP_TARGET_CAP = 8000;
export const STEP_TARGET_MAX = 10000;
export const STEP_BASELINE_DAYS = 7;
export const STEP_BASELINE_MIN_DAYS = 3;

// §17 Workout length (v0.5.2). † = heuristic judgement calls, not research values.
/** † Seconds of lifting per work set in the session estimate. */
export const SET_WORK_SEC = 45;
/** † Warm-up minutes in the session estimate. */
export const WARMUP_SEC = 300;
/** † Grow a suggested day only when it is at least this far under the budget. */
export const GROW_GAP_SEC = 600;
/** † Most sets per exercise after growing: compounds / isolation. */
export const MAX_SETS_COMPOUND = 5;
export const MAX_SETS_ISOLATION = 4;
/** † Floor when trimming: compounds / isolation. */
export const MIN_SETS_COMPOUND = 2;
export const MIN_SETS_ISOLATION = 1;
/** † Most direct sets for one muscle in one session after growing, per level. */
export const MAX_DIRECT_SETS_PER_SESSION = { beginner: 4, intermediate: 6, advanced: 8 } as const;
/** Helper (secondary) muscles: never trim below the minimum effective dose (Pelland) or grow past the §11 flag. */
export const SECONDARY_FLOOR = 4;
export const SECONDARY_CEILING = 25;

// ---- Food log (ALGORITHMS §18) -------------------------------------------------------------

/**
 * † Create food: kcal is checked against the general Atwater factors (4 kcal/g protein and
 * carbohydrate, 9 kcal/g fat; FAO 2003, "Food energy: methods of analysis and conversion
 * factors"). Within 12 % counts as consistent; fibre-rich foods can sit lower. A hint only.
 */
export const ATWATER_TOLERANCE = 0.12;

/** Standard meals, in the order the day shows them. */
export const STANDARD_MEALS = ['breakfast', 'lunch', 'snack', 'dinner'] as const;

// ---- Body tracking (ALGORITHMS §19) --------------------------------------------------------

/** RELIABILITY: a weigh-in more than 3 % away from the trend asks before saving. */
export const WEIGH_IN_OUTLIER_PCT = 3;
/**
 * † Tape: each site is measured twice and averaged (RESEARCH "measure each twice"); readings
 * more than 2 cm apart ask for a third look (BUILD_PLAN Phase 6).
 */
export const REMEASURE_GAP_CM = 2;
/** Progress ranges in days back from today (4 W = 28 days including today). */
export const PROGRESS_RANGE_DAYS = { '4w': 28, '12w': 84 } as const;
/** Strength tab: how many of the most-logged lifts to offer. */
export const STRENGTH_TOP_LIFTS = 4;
/** RESEARCH: fat loss of 0.5–1 % a week keeps muscle; faster loss is not "recomposition". */
export const RECOMP_MAX_LOSS_PCT_WEEK = 1;
/** Float tolerance at rule boundaries (exactly 3 % or exactly 2 cm does not trigger). */
export const RULE_EPSILON = 1e-9;

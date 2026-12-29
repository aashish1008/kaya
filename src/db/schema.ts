import { z } from 'zod';
import { isLocalDate, type LocalDate } from '../domain/localDate';

/**
 * Row schemas for every table in docs/DATA_MODEL.md (PWA edition).
 * Every write goes through these (RELIABILITY.md §3). Ranges from RELIABILITY §3;
 * neck/chest/arm/thigh/hips bounds are generous sanity limits.
 */

const id = z.string().min(1);
const date = z
  .string()
  .refine((v) => isLocalDate(v), 'Expected a real YYYY-MM-DD date')
  .transform((v) => v as LocalDate);
const epoch = z.number().int().nonnegative();
const tz = z.string().min(1);
const flag = z.union([z.literal(0), z.literal(1)]);
const deletedAt = epoch.nullable();
const json = z.unknown();

/** set_log.set_idx ranges: work sets, warm-ups added in the session, starting-weight tries. */
export const SET_IDX = { work: 0, warmup: 50, startingTry: 100, max: 149 } as const;

export const LIMITS = {
  weightKg: [30, 250],
  heightCm: [120, 230],
  waistCm: [50, 200],
  neckCm: [20, 80],
  chestCm: [50, 200],
  armCm: [15, 80],
  thighCm: [25, 120],
  hipsCm: [50, 200],
  setWeightKg: [0, 500],
  reps: [0, 100],
  seconds: [0, 3600],
  rir: [0, 10],
  foodGrams: [1, 3000],
  kcalPer100g: [0, 950],
  /** One food_log row (a portion or a quick add). */
  logKcal: [0, 10000],
  steps: [0, 100000],
} as const;

const range = ([min, max]: readonly [number, number]) => z.number().min(min).max(max);

// ---- Profile & targets -------------------------------------------------------

export const equipmentEnum = z.enum(['machines', 'dumbbells', 'barbell', 'cables', 'pullup_bar']);
export type Equipment = z.infer<typeof equipmentEnum>;

export const profileSchema = z.object({
  id,
  name: z.string().max(80),
  birth_date: date,
  sex: z.literal('male'),
  height_cm: range(LIMITS.heightCm),
  activity_level: z.number().int().min(1).max(5),
  diet_type: z.enum(['veg', 'egg', 'nonveg']),
  training_days: z.number().int().min(1).max(7),
  checkin_weekday: z.number().int().min(0).max(6),
  db_increment_kg: z.number().positive().max(10),
  bb_upper_increment_kg: z.number().positive().max(10),
  bb_lower_increment_kg: z.number().positive().max(20),
  machine_increment_kg: z.number().positive().max(20),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  level_started_on: date,
  equipment: z.array(equipmentEnum),
  /** Usual training start, local "HH:MM" (v1.2.0); missing in older profiles and backups. */
  training_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable()
    .optional(),
  created_at: epoch,
  updated_at: epoch,
});

export const targetsSchema = z.object({
  id,
  effective_from: date,
  kcal: z.number().int().min(1000).max(6000),
  protein_g: z.number().int().min(0).max(500),
  carbs_g: z.number().int().min(0).max(1000),
  fat_g: z.number().int().min(0).max(400),
  fibre_g: z.number().int().min(0).max(100),
  steps: z.number().int().min(0).max(LIMITS.steps[1]),
  tdee_estimate: z.number().int().min(1000).max(7000),
  reason: z.string().max(500),
});

export const goalSchema = z.object({
  id,
  kind: z.enum(['weight', 'waist', 'bodyfat', 'strength', 'custom']),
  label: z.string().min(1).max(120),
  exercise_id: id.nullable(),
  target_value: z.number().finite(),
  target_reps: z.number().int().min(1).max(100).nullable(),
  start_value: z.number().finite(),
  start_date: date,
  target_date: date.nullable(),
  achieved_on: date.nullable(),
  archived: flag,
});

// ---- Training ------------------------------------------------------------------

export const muscleEnum = z.enum([
  'chest',
  'back',
  'front_delts',
  'side_delts',
  'rear_delts',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'abs',
]);

export const exerciseSchema = z.object({
  id,
  name: z.string().min(1).max(120),
  primary_muscle: muscleEnum,
  secondary_muscles: z.array(muscleEnum),
  equipment: z.enum(['barbell', 'bodyweight', 'cable', 'dumbbell', 'machine', 'other']),
  mechanic: z.enum(['compound', 'isolation']),
  easier_id: id.nullable(),
  harder_id: id.nullable(),
  cues: z.string().max(2000),
  is_custom: flag,
  is_time_based: flag,
  load: z.enum(['external', 'bodyweight', 'added', 'assisted', 'time']),
  howto: z
    .object({
      setup: z.array(z.string().max(300)),
      steps: z.array(z.string().max(300)),
      breathe: z.string().max(300),
      mistakes: z.array(z.string().max(300)),
      feel: z.string().max(300),
    })
    .nullable(),
});

export const programSchema = z.object({
  id,
  name: z.string().min(1),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  days_per_week: z.number().int().min(1).max(7),
  notes: z.string(),
  week_pattern: json.nullable(),
});

export const programDaySchema = z.object({
  id,
  program_id: id,
  day_index: z.number().int().min(0),
  name: z.string().min(1),
  cardio: json.nullable(),
  /** 1 = an optional day (e.g. Upper/Lower Saturday arms): not counted as planned (§20). */
  optional: flag.default(0),
});

export const programExerciseSchema = z
  .object({
    id,
    program_day_id: id,
    order_idx: z.number().int().min(0),
    exercise_id: id,
    sets: z.number().int().min(1).max(10),
    rep_min: z.number().int().min(1).max(100),
    rep_max: z.number().int().min(1).max(100),
    target_rir: z.number().int().min(0).max(5),
    rest_sec: z.number().int().min(0).max(600),
    progression: z.enum(['linear', 'double']),
    is_time_based: flag,
  })
  .refine((r) => r.rep_max >= r.rep_min, 'rep_max must be ≥ rep_min');

export const scheduleSchema = z.object({
  id,
  program_id: id,
  start_date: date,
  week_pattern: json,
});

export const workoutSessionSchema = z.object({
  id,
  program_day_id: id.nullable(),
  date,
  started_at: epoch,
  ended_at: epoch.nullable(),
  tz,
  name: z.string().min(1).max(120),
  notes: z.string().max(2000),
  is_deload: flag,
  feel: z.enum(['easy', 'right', 'hard']).nullable(),
  bodyweight_kg: range(LIMITS.weightKg).nullable(),
});

export const setLogSchema = z.object({
  id,
  session_id: id,
  exercise_id: id,
  // 0–49 work sets, 50–99 warm-ups, 100–149 starting-weight tries (see SET_IDX).
  set_idx: z.number().int().min(0).max(149),
  is_warmup: flag,
  weight_kg: range(LIMITS.setWeightKg),
  reps: z.number().int().min(LIMITS.reps[0]).max(LIMITS.reps[1]).nullable(),
  seconds: z.number().int().min(LIMITS.seconds[0]).max(LIMITS.seconds[1]).nullable(),
  rir: z.number().int().min(LIMITS.rir[0]).max(LIMITS.rir[1]).nullable(),
  completed: flag,
  completed_at: epoch.nullable(),
  deleted_at: deletedAt,
});

export const exerciseStateSchema = z.object({
  exercise_id: id,
  current_weight_kg: range(LIMITS.setWeightKg),
  current_rep_target: z.number().int().min(1).max(100),
  consecutive_stalls: z.number().int().min(0),
  consecutive_misses: z.number().int().min(0),
  mode: z.enum(['linear', 'double']),
  updated_at: epoch,
});

// ---- Nutrition -----------------------------------------------------------------

export const foodSchema = z
  .object({
    id,
    name: z.string().min(1).max(120),
    aliases: z.string().max(500),
    category: z.string().max(40),
    basis: z.enum(['per100g', 'perServing']),
    kcal: z.number().min(0),
    protein_g: z.number().min(0).max(100),
    carbs_g: z.number().min(0).max(100),
    fat_g: z.number().min(0).max(100),
    fibre_g: z.number().min(0).max(100).nullable(),
    serving_name: z.string().max(60).nullable(),
    serving_g: z.number().positive().max(LIMITS.foodGrams[1]).nullable(),
    state: z.enum(['raw', 'cooked', 'na']),
    source: z.enum(['IFCT2017', 'NVIF', 'INDB', 'USDA', 'LABEL', 'RECIPE', 'USER']),
    verified: flag,
    is_favourite: flag,
    is_seed: flag,
    check_note: z.string().max(200).nullable(),
    /** v0.6.0: household units (katori, cube, tsp…), grams per one. Older rows have none. */
    units: z
      .array(
        z.object({
          name: z.string().min(1).max(30),
          g: z.number().positive().max(LIMITS.foodGrams[1]),
        }),
      )
      .max(8)
      .default([]),
  })
  .refine((f) => f.basis === 'per100g' || f.serving_g != null, 'perServing foods need serving_g')
  .refine((f) => {
    const per100 = f.basis === 'per100g' ? f.kcal : (f.kcal / (f.serving_g ?? 1)) * 100;
    return per100 >= LIMITS.kcalPer100g[0] && per100 <= LIMITS.kcalPer100g[1];
  }, 'kcal per 100 g must be 0–950');

export const mealTemplateSchema = z.object({ id, name: z.string().min(1).max(80) });

export const mealTemplateItemSchema = z.object({
  id,
  template_id: id,
  food_id: id,
  grams: range(LIMITS.foodGrams),
  /** v0.6.0: order within the meal (older rows: 0, then by id). */
  position: z.number().int().min(0).max(100).default(0),
});

export const foodLogSchema = z.object({
  id,
  date,
  meal: z.string().min(1).max(40),
  food_id: id.nullable(),
  name_snapshot: z.string().min(1).max(120),
  grams: range(LIMITS.foodGrams),
  kcal: range(LIMITS.logKcal),
  protein_g: z.number().min(0).max(1000),
  carbs_g: z.number().min(0).max(2000),
  fat_g: z.number().min(0).max(1000),
  fibre_g: z.number().min(0).max(500),
  logged_at: epoch,
  tz,
  deleted_at: deletedAt,
});

// ---- Body ------------------------------------------------------------------------

export const weightLogSchema = z.object({
  id,
  date,
  weight_kg: range(LIMITS.weightKg),
  logged_at: epoch,
  tz,
  deleted_at: deletedAt,
});

export const measurementSchema = z.object({
  id,
  date,
  waist_navel_cm: range(LIMITS.waistCm).nullable(),
  neck_cm: range(LIMITS.neckCm).nullable(),
  chest_cm: range(LIMITS.chestCm).nullable(),
  arm_cm: range(LIMITS.armCm).nullable(),
  thigh_cm: range(LIMITS.thighCm).nullable(),
  hips_cm: range(LIMITS.hipsCm).nullable(),
  notes: z.string().max(500),
  tz,
  deleted_at: deletedAt,
});

export const photoSchema = z.object({
  id,
  date,
  pose: z.enum(['front', 'side', 'back']),
  flexed: flag,
  mime: z.literal('image/jpeg'),
  bytes: z.instanceof(ArrayBuffer).nullable(),
  width: z.number().int().positive().max(4096),
  height: z.number().int().positive().max(4096),
  deleted_at: deletedAt,
});

export const stepsLogSchema = z.object({
  id,
  date,
  steps: z.number().int().min(LIMITS.steps[0]).max(LIMITS.steps[1]),
  source: z.enum(['manual', 'healthkit']),
});

export const supplementEventSchema = z.object({
  id,
  date,
  kind: z.enum(['creatine_start', 'creatine_stop', 'illness', 'high_sodium', 'other']),
  note: z.string().max(500),
});

export const scheduleOverrideSchema = z
  .object({
    id,
    date,
    kind: z.enum(['moved', 'skipped', 'swapped']),
    program_day_id: id,
    to_date: date.nullable(),
    created_at: epoch,
  })
  .refine(
    (r) => (r.kind !== 'skipped') === (r.to_date != null),
    'moved and swapped need to_date; skipped has none',
  );

export const programExerciseOverrideSchema = z.object({
  program_exercise_id: id,
  exercise_id: id,
  created_at: epoch,
});

export const customItemSchema = z.object({
  exercise_id: id,
  sets: z.number().int().min(1).max(6),
  rep_min: z.number().int().min(1).max(120),
  rep_max: z.number().int().min(1).max(120),
  target_rir: z.number().int().min(0).max(5),
  rest_sec: z.number().int().min(0).max(600),
  progression: z.enum(['linear', 'double']),
  is_time_based: flag,
});

/** v0.5.2: the user's own version of a program day (replaces its seeded rows). */
export const programDayCustomSchema = z.object({
  program_day_id: id,
  items: z.array(customItemSchema).min(1).max(15),
  updated_at: epoch,
});

export const exerciseSettingSchema = z.object({
  exercise_id: id,
  lightest_kg: range(LIMITS.setWeightKg),
  updated_at: epoch,
});

// ---- Check-ins -----------------------------------------------------------------

export const weeklyCheckinSchema = z.object({
  id,
  week_start: date,
  trend_start: z.number().nullable(),
  trend_end: z.number().nullable(),
  pct_change: z.number().nullable(),
  avg_kcal: z.number().nullable(),
  days_logged: z.number().int().min(0).max(28),
  tdee_backcalc: z.number().nullable(),
  tdee_used: z.number().nullable(),
  waist_change_cm: z.number().nullable(),
  recommendation: z.string().max(500),
  accepted: flag,
  created_at: epoch,
});

// ---- App tables ------------------------------------------------------------------

export const metaSchema = z.object({ key: z.string().min(1), value: json });

export const diagnosticSchema = z.object({
  id,
  at: epoch,
  level: z.enum(['error', 'warn']),
  message: z.string().max(2000),
  stack: z.string().max(8000).nullable(),
  context: json,
});

export const backupSnapshotSchema = z.object({
  id,
  created_at: epoch,
  from_version: z.number().int().min(0),
  to_version: z.number().int().min(1),
  data: z.record(z.string(), z.array(z.unknown())),
});

/** Every table: schema + whether it holds user data that export/import carries. */
export const TABLES = {
  profile: profileSchema,
  targets: targetsSchema,
  goal: goalSchema,
  exercise: exerciseSchema,
  program: programSchema,
  program_day: programDaySchema,
  program_exercise: programExerciseSchema,
  schedule: scheduleSchema,
  workout_session: workoutSessionSchema,
  set_log: setLogSchema,
  exercise_state: exerciseStateSchema,
  food: foodSchema,
  meal_template: mealTemplateSchema,
  meal_template_item: mealTemplateItemSchema,
  food_log: foodLogSchema,
  weight_log: weightLogSchema,
  measurement: measurementSchema,
  photo: photoSchema,
  steps_log: stepsLogSchema,
  supplement_event: supplementEventSchema,
  weekly_checkin: weeklyCheckinSchema,
  meta: metaSchema,
  diagnostics: diagnosticSchema,
  backup_snapshots: backupSnapshotSchema,
  schedule_override: scheduleOverrideSchema,
  program_exercise_override: programExerciseOverrideSchema,
  exercise_setting: exerciseSettingSchema,
  program_day_custom: programDayCustomSchema,
} as const;

export type TableName = keyof typeof TABLES;
export type Row<T extends TableName> = z.output<(typeof TABLES)[T]>;

export type Profile = Row<'profile'>;
export type Targets = Row<'targets'>;
export type Goal = Row<'goal'>;
export type Exercise = Row<'exercise'>;
export type Program = Row<'program'>;
export type ProgramDay = Row<'program_day'>;
export type ProgramExercise = Row<'program_exercise'>;
export type Schedule = Row<'schedule'>;
export type WorkoutSession = Row<'workout_session'>;
export type SetLog = Row<'set_log'>;
export type ExerciseStateRow = Row<'exercise_state'>;
export type Food = Row<'food'>;
export type MealTemplate = Row<'meal_template'>;
export type MealTemplateItem = Row<'meal_template_item'>;
export type FoodLog = Row<'food_log'>;
export type WeightLog = Row<'weight_log'>;
export type Measurement = Row<'measurement'>;
export type Photo = Row<'photo'>;
export type StepsLog = Row<'steps_log'>;
export type SupplementEvent = Row<'supplement_event'>;
export type WeeklyCheckin = Row<'weekly_checkin'>;
export type Meta = Row<'meta'>;
export type Diagnostic = Row<'diagnostics'>;
export type BackupSnapshot = Row<'backup_snapshots'>;
export type ScheduleOverride = Row<'schedule_override'>;
export type ProgramExerciseOverride = Row<'program_exercise_override'>;
export type ExerciseSetting = Row<'exercise_setting'>;
export type ProgramDayCustom = Row<'program_day_custom'>;
export type CustomItem = z.infer<typeof customItemSchema>;

/** Tables that never leave the phone through export (snapshots are internal). */
export const NOT_EXPORTED: readonly TableName[] = ['backup_snapshots'];

/** Tables with soft delete (deleted_at). */
export const SOFT_DELETE_TABLES = [
  'set_log',
  'food_log',
  'measurement',
  'weight_log',
  'photo',
] as const;
export type SoftDeleteTable = (typeof SOFT_DELETE_TABLES)[number];

/** Validate a row for a table; throws a ValidationError listing every problem. */
export function validate<T extends TableName>(table: T, row: unknown): Row<T> {
  const r = TABLES[table].safeParse(row);
  if (!r.success) {
    throw new ValidationError(
      table,
      r.error.issues.map((i) => `${i.path.join('.') || '(row)'}: ${i.message}`),
    );
  }
  return r.data as Row<T>;
}

export class ValidationError extends Error {
  constructor(
    readonly table: TableName,
    readonly issues: string[],
  ) {
    super(`Invalid ${table}: ${issues.join('; ')}`);
    this.name = 'ValidationError';
  }
}

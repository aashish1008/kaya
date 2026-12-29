import { nowMs, timeZone } from '../../lib/clock';
import type { LocalDate } from '../../domain/localDate';
import { newId, type KayaDB } from '../db';
import { validate, type Equipment, type Goal } from '../schema';
import { getMeta, setMeta } from './meta';
import { PROFILE_ID } from './profile';

/** Everything onboarding saves, already checked by the onboarding steps. */
export type OnboardingResult = {
  today: LocalDate;
  startDate: LocalDate;
  programId: string;
  /** Workout length (v0.5.2); default 60. */
  sessionMinutes?: 45 | 60 | 75 | 90;
  profile: {
    name: string;
    birthDate: LocalDate;
    heightCm: number;
    activityLevel: number;
    dietType: 'veg' | 'egg' | 'nonveg';
    trainingDays: number;
    /** Usual training start "HH:MM" (v1.2.0). */
    trainingTime?: string | null;
    equipment: Equipment[];
    dbIncrementKg: number;
    bbUpperIncrementKg: number;
    bbLowerIncrementKg: number;
    machineIncrementKg: number;
  };
  body: { weightKg: number; waistCm: number; neckCm: number };
  targets: {
    kcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fibreG: number;
    steps: number;
    tdee: number;
  };
  goals: {
    targetWeightKg: number | null;
    targetWaistCm: number | null;
    strength: { exerciseId: string; label: string; kg: number; reps: number } | null;
  };
};

export async function loadDraft<T>(db: KayaDB): Promise<T | undefined> {
  return getMeta<T>(db, 'onboarding_draft');
}

/** Write-through: the draft is saved after every change, so closing the app loses nothing. */
export async function saveDraft(db: KayaDB, draft: unknown): Promise<void> {
  await setMeta(db, 'onboarding_draft', draft);
}

/**
 * Finish setup in one transaction: profile, first targets, goals, first weigh-in and
 * measurement, and the training schedule. Either all of it is saved or none of it.
 */
export async function completeOnboarding(db: KayaDB, r: OnboardingResult): Promise<void> {
  const now = nowMs();
  const zone = timeZone();
  const program = await db.program.get(r.programId);
  if (!program?.week_pattern) throw new Error(`Program ${r.programId} is not loaded yet`);

  const profile = validate('profile', {
    id: PROFILE_ID,
    name: r.profile.name.trim(),
    birth_date: r.profile.birthDate,
    sex: 'male',
    height_cm: r.profile.heightCm,
    activity_level: r.profile.activityLevel,
    diet_type: r.profile.dietType,
    training_days: r.profile.trainingDays,
    training_time: r.profile.trainingTime ?? null,
    checkin_weekday: 0,
    db_increment_kg: r.profile.dbIncrementKg,
    bb_upper_increment_kg: r.profile.bbUpperIncrementKg,
    bb_lower_increment_kg: r.profile.bbLowerIncrementKg,
    machine_increment_kg: r.profile.machineIncrementKg,
    level: 'beginner',
    level_started_on: r.startDate,
    equipment: r.profile.equipment,
    created_at: now,
    updated_at: now,
  });
  const targets = validate('targets', {
    id: newId(),
    effective_from: r.today,
    kcal: r.targets.kcal,
    protein_g: r.targets.proteinG,
    carbs_g: r.targets.carbsG,
    fat_g: r.targets.fatG,
    fibre_g: r.targets.fibreG,
    steps: r.targets.steps,
    tdee_estimate: r.targets.tdee,
    reason: 'Starting estimate (onboarding)',
  });
  const goals = [
    r.goals.targetWeightKg != null &&
      validate('goal', {
        id: newId(),
        kind: 'weight',
        label: 'Target weight',
        exercise_id: null,
        target_value: r.goals.targetWeightKg,
        target_reps: null,
        start_value: r.body.weightKg,
        start_date: r.today,
        target_date: null,
        achieved_on: null,
        archived: 0,
      }),
    r.goals.targetWaistCm != null &&
      validate('goal', {
        id: newId(),
        kind: 'waist',
        label: 'Target waist',
        exercise_id: null,
        target_value: r.goals.targetWaistCm,
        target_reps: null,
        start_value: r.body.waistCm,
        start_date: r.today,
        target_date: null,
        achieved_on: null,
        archived: 0,
      }),
    r.goals.strength &&
      validate('goal', {
        id: newId(),
        kind: 'strength',
        label: r.goals.strength.label,
        exercise_id: r.goals.strength.exerciseId,
        target_value: r.goals.strength.kg,
        target_reps: r.goals.strength.reps,
        start_value: 0,
        start_date: r.today,
        target_date: null,
        achieved_on: null,
        archived: 0,
      }),
  ].filter((g): g is Goal => Boolean(g));
  const weight = validate('weight_log', {
    id: newId(),
    date: r.today,
    weight_kg: r.body.weightKg,
    logged_at: now,
    tz: zone,
    deleted_at: null,
  });
  const measurement = validate('measurement', {
    id: newId(),
    date: r.today,
    waist_navel_cm: r.body.waistCm,
    neck_cm: r.body.neckCm,
    chest_cm: null,
    arm_cm: null,
    thigh_cm: null,
    hips_cm: null,
    notes: '',
    tz: zone,
    deleted_at: null,
  });
  const schedule = validate('schedule', {
    id: newId(),
    program_id: r.programId,
    start_date: r.startDate,
    week_pattern: program.week_pattern,
  });

  await db.transaction(
    'rw',
    [db.profile, db.targets, db.goal, db.weight_log, db.measurement, db.schedule, db.meta],
    async () => {
      await db.profile.put(profile);
      await db.meta.put({ key: 'session_minutes', value: r.sessionMinutes ?? 60 });
      await db.targets.put(targets);
      if (goals.length) await db.goal.bulkPut(goals);
      const sameDay = await db.weight_log.where('date').equals(r.today).first();
      await db.weight_log.put(sameDay ? { ...weight, id: sameDay.id } : weight);
      await db.measurement.put(measurement);
      await db.schedule.put(schedule);
      await db.meta.delete('onboarding_draft');
    },
  );
}

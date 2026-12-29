import type { SessionMinutes } from '../../db/repos/plan';
import { bodyFatNavyMale } from '../../domain/bodyfat';
import { BMI_ASIAN, DEFAULT_ACTIVITY_LEVEL, PROTEIN_G_PER_KG } from '../../domain/constants';
import { initialEnergy } from '../../domain/energy';
import { weightGoalEta, type EtaRange } from '../../domain/goals';
import {
  addDays,
  ageOn,
  daysBetween,
  isLocalDate,
  isoWeekday,
  type LocalDate,
} from '../../domain/localDate';
import {
  applyFloors,
  calorieTarget,
  macroTargets,
  type CalorieTarget,
  type Macros,
} from '../../domain/macros';
import { fail, ok, type Result } from '../../domain/result';
import { defaultProgramStart, weekIndex } from '../../lib/calendar';
import { LIMITS, type Equipment } from '../../db/schema';

/** In-progress onboarding answers. Saved after every step (meta.onboarding_draft). */
export type Draft = {
  step: number;
  disclaimerAccepted: boolean;
  startDate: LocalDate | null;
  name: string;
  birthDate: LocalDate | null;
  heightCm: number | null;
  weightKg: number | null;
  waistCm: number | null;
  neckCm: number | null;
  activityLevel: number;
  dietType: 'veg' | 'egg' | 'nonveg';
  trainingDays: number;
  /** Usual training start "HH:MM" (v1.2.0); missing in older drafts = 19:00. */
  trainingTime?: string;
  equipment: Equipment[];
  /** Workout length in minutes (v0.5.2); missing in older drafts = 60. */
  sessionMinutes?: SessionMinutes;
  dbIncrementKg: number;
  bbUpperIncrementKg: number;
  bbLowerIncrementKg: number;
  machineIncrementKg: number;
  targetWeightKg: number | null;
  targetWaistCm: number | null;
  strength: { exerciseId: string; kg: number | null; reps: number | null } | null;
  kcalOverride: number | null;
  proteinGPerKg: number;
};

export function emptyDraft(today: LocalDate): Draft {
  return {
    step: 0,
    disclaimerAccepted: false,
    startDate: defaultProgramStart(today),
    name: '',
    birthDate: null,
    heightCm: null,
    weightKg: null,
    waistCm: null,
    neckCm: null,
    activityLevel: DEFAULT_ACTIVITY_LEVEL,
    dietType: 'egg',
    trainingDays: 6,
    trainingTime: '19:00',
    equipment: ['machines', 'dumbbells', 'cables'],
    sessionMinutes: 60,
    dbIncrementKg: 2.5,
    bbUpperIncrementKg: 2.5,
    bbLowerIncrementKg: 5,
    machineIncrementKg: 5,
    targetWeightKg: null,
    targetWaistCm: null,
    strength: null,
    kcalOverride: null,
    proteinGPerKg: PROTEIN_G_PER_KG,
  };
}

/** Steps: 0 welcome + disclaimer, 1–6 counted ("Step n of 6"), 7 summary. */
export const STEPS = [
  'welcome',
  'start',
  'about',
  'body',
  'activity',
  'equipment',
  'goals',
  'summary',
] as const;
export type StepId = (typeof STEPS)[number];
export const COUNTED_STEPS = 6;

export const ACTIVITY_LEVELS = [
  { level: 1, label: 'Mostly sitting', description: 'Desk job, little or no exercise' },
  { level: 2, label: 'Lightly active', description: 'Desk job + about 3 workouts a week' },
  {
    level: 3,
    label: 'Moderately active',
    description: 'On your feet a lot, or 4–5 workouts a week',
  },
  { level: 4, label: 'Very active', description: 'Physical job, or hard training most days' },
  { level: 5, label: 'Extremely active', description: 'Physical job plus daily hard training' },
] as const;

export const EQUIPMENT_OPTIONS: { value: Equipment; label: string }[] = [
  { value: 'machines', label: 'Machines' },
  { value: 'dumbbells', label: 'Dumbbells' },
  { value: 'barbell', label: 'Barbell' },
  { value: 'cables', label: 'Cables' },
  { value: 'pullup_bar', label: 'Pull-up bar' },
];

/** Mondays to choose from: 4 weeks back to 2 weeks ahead (default first). */
export function startDateOptions(today: LocalDate): LocalDate[] {
  const def = defaultProgramStart(today);
  const thisMonday = isoWeekday(today) === 1 ? today : addDays(today, 1 - isoWeekday(today));
  const options = new Set<LocalDate>([def]);
  for (let w = -4; w <= 2; w++) options.add(addDays(thisMonday, w * 7));
  return [...options].sort();
}

const between = (n: number | null, [min, max]: readonly [number, number]) =>
  n != null && Number.isFinite(n) && n >= min && n <= max;

/** Lowest healthy weight for a height (BMI 18.5), rounded up to 0.5 kg. Goal weight also sets protein when BMI ≥ 30. */
export function minHealthyWeightKg(heightCm: number | null): number | null {
  if (heightCm == null || heightCm <= 0) return null;
  return Math.ceil(BMI_ASIAN.underweight * (heightCm / 100) ** 2 * 2) / 2;
}

/** Fields that can carry their own error message. */
export type FieldKey =
  | 'disclaimer'
  | 'startDate'
  | 'name'
  | 'birthDate'
  | 'heightCm'
  | 'weightKg'
  | 'waistCm'
  | 'neckCm'
  | 'trainingDays'
  | 'equipment'
  | 'increments'
  | 'targetWeightKg'
  | 'targetWaistCm'
  | 'strength';

export type Issue = { field: FieldKey; message: string };

/** Problems that block Continue on a step, each tied to its field (empty = OK). */
export function stepIssues(step: StepId, d: Draft, today: LocalDate): Issue[] {
  const e: Issue[] = [];
  const add = (field: FieldKey, message: string) => e.push({ field, message });
  switch (step) {
    case 'welcome':
      if (!d.disclaimerAccepted) add('disclaimer', 'Tick the box to confirm you have read this');
      break;
    case 'start':
      if (!d.startDate || isoWeekday(d.startDate) !== 1) add('startDate', 'Pick a Monday');
      break;
    case 'about': {
      if (!d.name.trim()) add('name', 'Enter your name');
      if (!d.birthDate || !isLocalDate(d.birthDate)) add('birthDate', 'Enter your date of birth');
      else {
        const age = ageOn(d.birthDate, today);
        if (age < 18 || age > 90) add('birthDate', 'Kaya is built for adults aged 18–90');
      }
      break;
    }
    case 'body':
      if (!between(d.heightCm, LIMITS.heightCm)) add('heightCm', 'Height must be 120–230 cm');
      if (!between(d.weightKg, LIMITS.weightKg)) add('weightKg', 'Weight must be 30–250 kg');
      if (!between(d.waistCm, LIMITS.waistCm)) add('waistCm', 'Waist must be 50–200 cm');
      if (!between(d.neckCm, LIMITS.neckCm)) add('neckCm', 'Neck must be 20–80 cm');
      else if (d.waistCm != null && d.neckCm != null && d.neckCm >= d.waistCm) {
        add('neckCm', 'Waist must be larger than neck');
      }
      break;
    case 'activity':
      if (d.trainingDays < 1 || d.trainingDays > 7)
        add('trainingDays', 'Training days must be 1–7');
      break;
    case 'equipment':
      if (d.equipment.length === 0) add('equipment', 'Pick at least one');
      if (
        [d.dbIncrementKg, d.bbUpperIncrementKg, d.bbLowerIncrementKg, d.machineIncrementKg].some(
          (v) => !(v > 0 && v <= 20),
        )
      ) {
        add('increments', 'Weight jumps must be more than 0 and at most 20 kg');
      }
      break;
    case 'goals':
      if (d.targetWeightKg != null) {
        const min = minHealthyWeightKg(d.heightCm);
        if (!between(d.targetWeightKg, LIMITS.weightKg)) {
          add('targetWeightKg', 'Target weight must be 30–250 kg');
        } else if (min != null && d.targetWeightKg < min) {
          add(
            'targetWeightKg',
            `Target weight should be at least ${min} kg (a healthy BMI for your height)`,
          );
        }
      }
      if (d.targetWaistCm != null && !between(d.targetWaistCm, LIMITS.waistCm)) {
        add('targetWaistCm', 'Target waist must be 50–200 cm');
      }
      if (
        d.strength &&
        (!d.strength.exerciseId ||
          !between(d.strength.kg, LIMITS.setWeightKg) ||
          !between(d.strength.reps, [1, 30]))
      ) {
        add('strength', 'Strength goal needs an exercise, kg and reps');
      }
      break;
    case 'summary':
      break;
  }
  return e;
}

export function stepErrors(step: StepId, d: Draft, today: LocalDate): string[] {
  return stepIssues(step, d, today).map((i) => i.message);
}

/** First error for a field, for inline display. */
export function fieldError(issues: readonly Issue[], field: FieldKey): string | undefined {
  return issues.find((i) => i.field === field)?.message;
}

export type Estimate = {
  ageYears: number;
  bmr: number;
  tdee: number;
  bodyFatPct: number | null;
  target: CalorieTarget;
  /** The target the plan suggests before any edit. */
  suggestedKcal: number;
  macros: Macros;
};

/** Starting estimate from the answers so far (shown live from the body step on). */
export function estimate(d: Draft, today: LocalDate): Result<Estimate> {
  if (!d.birthDate || d.weightKg == null || d.heightCm == null)
    return fail('Need age, height and weight');
  const ageYears = ageOn(d.birthDate, today);
  const energy = initialEnergy({
    weightKg: d.weightKg,
    heightCm: d.heightCm,
    ageYears,
    activityLevel: d.activityLevel,
  });
  if (!energy.ok) return energy;
  const bf =
    d.waistCm != null && d.neckCm != null
      ? bodyFatNavyMale({ waistCm: d.waistCm, neckCm: d.neckCm, heightCm: d.heightCm })
      : null;
  const bodyFatPct = bf?.ok ? bf.value : null;
  const suggested = calorieTarget({
    tdee: energy.value.tdee,
    bmr: energy.value.bmr,
    estBfPct: bodyFatPct,
  });
  const target =
    d.kcalOverride != null
      ? applyFloors(d.kcalOverride, energy.value.tdee, energy.value.bmr)
      : suggested;
  // macroTargets clamps protein to 1.6–2.2 g/kg.
  const macros = macroTargets({
    kcal: target.kcal,
    weightKg: d.weightKg,
    heightCm: d.heightCm,
    goalWeightKg: d.targetWeightKg,
    proteinGPerKg: d.proteinGPerKg,
  });
  return ok({
    ageYears,
    bmr: energy.value.bmr,
    tdee: energy.value.tdee,
    bodyFatPct,
    target,
    suggestedKcal: suggested.kcal,
    macros,
  });
}

/** ETA for the weight goal as a date range, if it is a loss goal. */
export function weightEta(d: Draft, today: LocalDate): EtaRange | null {
  if (d.weightKg == null || d.targetWeightKg == null) return null;
  const r = weightGoalEta(d.weightKg, d.targetWeightKg, today);
  return r.ok ? r.value : null;
}

/** "You'll start in week 2" style hint for a chosen start date. */
export function startWeekHint(start: LocalDate, today: LocalDate): string {
  if (daysBetween(today, start) > 0) return `Starts in ${daysBetween(today, start)} days`;
  const w = weekIndex(start, today);
  return w === 1 ? 'Starts today, week 1' : `Already in week ${w}`;
}

export const kcalFmt = (n: number) => n.toLocaleString('en-GB');

export const STARTING_STEPS_TARGET = 8000;
export const PROGRAM_ID = 'beginner_alt';

/** Turn finished answers into what completeOnboarding saves. Null if anything is missing. */
export function toResult(
  d: Draft,
  today: LocalDate,
  strengthLabel: string | null,
): import('../../db/repos/onboarding').OnboardingResult | null {
  const est = estimate(d, today);
  if (
    !est.ok ||
    !d.startDate ||
    !d.birthDate ||
    d.heightCm == null ||
    d.weightKg == null ||
    d.waistCm == null ||
    d.neckCm == null
  ) {
    return null;
  }
  const s = d.strength;
  return {
    today,
    startDate: d.startDate,
    programId: PROGRAM_ID,
    sessionMinutes: d.sessionMinutes ?? 60,
    profile: {
      name: d.name,
      birthDate: d.birthDate,
      heightCm: d.heightCm,
      activityLevel: d.activityLevel,
      dietType: d.dietType,
      trainingDays: d.trainingDays,
      trainingTime: d.trainingTime ?? '19:00',
      equipment: d.equipment,
      dbIncrementKg: d.dbIncrementKg,
      bbUpperIncrementKg: d.bbUpperIncrementKg,
      bbLowerIncrementKg: d.bbLowerIncrementKg,
      machineIncrementKg: d.machineIncrementKg,
    },
    body: { weightKg: d.weightKg, waistCm: d.waistCm, neckCm: d.neckCm },
    targets: {
      kcal: est.value.target.kcal,
      proteinG: est.value.macros.proteinG,
      carbsG: est.value.macros.carbsG,
      fatG: est.value.macros.fatG,
      fibreG: est.value.macros.fibreG,
      steps: STARTING_STEPS_TARGET,
      tdee: est.value.tdee,
    },
    goals: {
      targetWeightKg: d.targetWeightKg,
      targetWaistCm: d.targetWaistCm,
      strength:
        s && s.kg != null && s.reps != null
          ? {
              exerciseId: s.exerciseId,
              label: strengthLabel ?? 'Strength goal',
              kg: s.kg,
              reps: s.reps,
            }
          : null,
    },
  };
}

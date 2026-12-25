import type { Level } from './progression';
import { VOLUME_SECONDARY_CREDIT } from './constants';
import { volumeBand, type Band, type ExerciseMuscles, type Muscle } from './volume';

export type ProgramExerciseDefaults = {
  sets: number;
  rep_min: number;
  rep_max: number;
  target_rir: number;
  rest_sec: number;
  progression: 'linear' | 'double';
  is_time_based: 0 | 1;
};

const ARMS: readonly Muscle[] = ['biceps', 'triceps', 'forearms'];
const LEGS: readonly Muscle[] = ['quads', 'hamstrings', 'glutes'];

export type DefaultsInput = {
  mechanic: 'compound' | 'isolation';
  primary_muscle: Muscle;
  is_time_based: 0 | 1;
  load: 'external' | 'bodyweight' | 'added' | 'assisted' | 'time';
  equipment: 'barbell' | 'bodyweight' | 'cable' | 'dumbbell' | 'machine' | 'other';
};

/**
 * §12 defaults for an exercise the user adds to a day, matched to how PROGRAM.md trains
 * similar lifts. Compounds 3 × 6–10, rest 120 s; barbell compounds 3 × 5–8, rest 180 s;
 * other leg compounds rest 150 s. Isolation 3 × 10–15, rest 75 s; rear delts 15–20 and side
 * delts 12–20, rest 60 s; arms 2 × 10–15, rest 60 s; abs 3 × 8–15 reps or 20–40 s, rest 60 s.
 * Linear progression only for beginner compounds with external load; otherwise double.
 * RIR is stored as 2 (the workout uses the week's RIR).
 */
export function defaultPrescription(ex: DefaultsInput, level: Level): ProgramExerciseDefaults {
  const base = { target_rir: 2, is_time_based: ex.is_time_based };
  const iso = (sets: number, rep_min: number, rep_max: number, rest_sec: number) => ({
    ...base,
    sets,
    rep_min,
    rep_max,
    rest_sec,
    progression: 'double' as const,
  });
  if (ex.mechanic === 'compound') {
    const barbell = ex.equipment === 'barbell';
    return {
      ...base,
      sets: 3,
      rep_min: barbell ? 5 : 6,
      rep_max: barbell ? 8 : 10,
      rest_sec: barbell ? 180 : LEGS.includes(ex.primary_muscle) ? 150 : 120,
      progression: level === 'beginner' && ex.load === 'external' ? 'linear' : 'double',
    };
  }
  if (ex.primary_muscle === 'abs') {
    return ex.is_time_based ? iso(3, 20, 40, 60) : iso(3, 8, 15, 60);
  }
  if (ex.primary_muscle === 'rear_delts') return iso(3, 15, 20, 60);
  if (ex.primary_muscle === 'side_delts') return iso(3, 12, 20, 60);
  if (ARMS.includes(ex.primary_muscle)) return iso(2, 10, 15, 60);
  return iso(3, 10, 15, 75);
}

export type PlannedEntry = { sets: number; muscles: ExerciseMuscles; times: number };

/** §11 planned fractional sets per muscle for a week (`times` = how often the day occurs). */
export function plannedVolume(entries: readonly PlannedEntry[]): Partial<Record<Muscle, number>> {
  const out: Partial<Record<Muscle, number>> = {};
  for (const e of entries) {
    const n = e.sets * e.times;
    out[e.muscles.primary] = (out[e.muscles.primary] ?? 0) + n;
    for (const m of e.muscles.secondary) out[m] = (out[m] ?? 0) + n * VOLUME_SECONDARY_CREDIT;
  }
  return out;
}

export type RemovalWarning = { muscle: Muscle; sets: number; band: Band };

/**
 * Muscles that removing an entry would newly take below their §11 band minimum. A muscle
 * already below stays quiet. `times` counts how often the day occurs in the calendar week
 * being edited (full-body and split weeks are judged separately).
 */
export function removalWarnings(
  before: Partial<Record<Muscle, number>>,
  removed: PlannedEntry | readonly PlannedEntry[],
  level: Level,
): RemovalWarning[] {
  // Several exercises removed together: their sets add up (v1.1.0 multi-remove).
  const loss = plannedVolume(Array.isArray(removed) ? removed : [removed as PlannedEntry]);
  const out: RemovalWarning[] = [];
  for (const [m, lost] of Object.entries(loss) as [Muscle, number][]) {
    const was = before[m] ?? 0;
    const now = Math.max(0, was - lost);
    const band = volumeBand(level, m);
    if (was >= band.min && now < band.min) out.push({ muscle: m, sets: now, band });
  }
  return out;
}

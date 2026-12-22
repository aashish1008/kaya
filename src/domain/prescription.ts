import type { Level } from './progression';
import { VOLUME_SECONDARY_CREDIT, VOLUME_WARN_BELOW } from './constants';
import { volumeBand, type Band, type ExerciseMuscles, type Muscle } from './volume';

export type Prescription = {
  sets: number;
  rep_min: number;
  rep_max: number;
  target_rir: number;
  rest_sec: number;
  progression: 'linear' | 'double';
  is_time_based: 0 | 1;
};

const ARMS: readonly Muscle[] = ['biceps', 'triceps', 'forearms'];

/**
 * §12 defaults for an exercise the user adds to a day. Reps: compounds 6–10, accessories
 * 10–15, arms 10–15, abs 10–20 reps or 20–60 s. Rest: compounds 120 s, isolation 75 s,
 * arms and abs 60 s. RIR 2 (the app sets the week's RIR when the workout runs).
 * Beginner compounds progress linearly (PROGRAM.md); everything else uses double progression.
 */
export function defaultPrescription(
  ex: { mechanic: 'compound' | 'isolation'; primary_muscle: Muscle; is_time_based: 0 | 1 },
  level: Level,
): Prescription {
  const base = { target_rir: 2, is_time_based: ex.is_time_based };
  if (ex.mechanic === 'compound') {
    return {
      ...base,
      sets: 3,
      rep_min: 6,
      rep_max: 10,
      rest_sec: 120,
      progression: level === 'beginner' ? 'linear' : 'double',
    };
  }
  if (ex.primary_muscle === 'abs') {
    return {
      ...base,
      sets: 3,
      rep_min: ex.is_time_based ? 20 : 10,
      rep_max: ex.is_time_based ? 60 : 20,
      rest_sec: 60,
      progression: 'double',
    };
  }
  if (ARMS.includes(ex.primary_muscle)) {
    return { ...base, sets: 2, rep_min: 10, rep_max: 15, rest_sec: 60, progression: 'double' };
  }
  return { ...base, sets: 3, rep_min: 10, rep_max: 15, rest_sec: 75, progression: 'double' };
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
 * Muscles that removing an entry would newly take below their §11 band minimum, or below
 * the "warn under 4" floor. A muscle already below stays quiet (it was warned before).
 */
export function removalWarnings(
  before: Partial<Record<Muscle, number>>,
  removed: PlannedEntry,
  level: Level,
): RemovalWarning[] {
  const loss = plannedVolume([removed]);
  const out: RemovalWarning[] = [];
  for (const [m, lost] of Object.entries(loss) as [Muscle, number][]) {
    const was = before[m] ?? 0;
    const now = Math.max(0, was - lost);
    const band = volumeBand(level, m);
    const crosses = (line: number) => was >= line && now < line;
    if (crosses(band.min) || crosses(VOLUME_WARN_BELOW)) out.push({ muscle: m, sets: now, band });
  }
  return out;
}

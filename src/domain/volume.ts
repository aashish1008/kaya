import { VOLUME_FLAG_ABOVE, VOLUME_SECONDARY_CREDIT, VOLUME_WARN_BELOW } from './constants';
import type { Level } from './progression';

export type Muscle =
  | 'chest'
  | 'back'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'abs';

export type ExerciseMuscles = { primary: Muscle; secondary: readonly Muscle[] };
export type CompletedSet = { exerciseId: string; isWarmup: boolean; completed: boolean };

/** §11: each completed work set = 1 for the primary muscle, 0.5 for each secondary. */
export function weeklyVolume(
  sets: readonly CompletedSet[],
  muscles: ReadonlyMap<string, ExerciseMuscles>,
): Partial<Record<Muscle, number>> {
  const out: Partial<Record<Muscle, number>> = {};
  for (const s of sets) {
    if (!s.completed || s.isWarmup) continue;
    const m = muscles.get(s.exerciseId);
    if (!m) continue;
    out[m.primary] = (out[m.primary] ?? 0) + 1;
    for (const sec of m.secondary) out[sec] = (out[sec] ?? 0) + VOLUME_SECONDARY_CREDIT;
  }
  return out;
}

export type Band = { min: number; max: number };

/** Priority muscles for this user's goal (chest, arms, abs). */
export const PRIORITY_MUSCLES: readonly Muscle[] = ['chest', 'biceps', 'triceps', 'abs'];

/** §11 target band of weekly fractional sets for a muscle at a level. */
export function volumeBand(level: Level, muscle: Muscle): Band {
  const priority = PRIORITY_MUSCLES.includes(muscle);
  switch (level) {
    case 'beginner':
      return muscle === 'abs' ? { min: 3, max: 6 } : { min: 6, max: 10 };
    case 'intermediate':
      return priority ? { min: 12, max: 16 } : { min: 10, max: 16 };
    case 'advanced':
      return priority ? { min: 14, max: 20 } : { min: 8, max: 12 };
  }
}

export type VolumeStatus = 'very_low' | 'below' | 'in_band' | 'above' | 'very_high';

/** Warn under 4 sets (or under the band, if the band starts lower), flag over 25. Neutral wording in the UI. */
export function volumeStatus(sets: number, band: Band): VolumeStatus {
  if (sets < Math.min(VOLUME_WARN_BELOW, band.min)) return 'very_low';
  if (sets > VOLUME_FLAG_ABOVE) return 'very_high';
  if (sets < band.min) return 'below';
  if (sets > band.max) return 'above';
  return 'in_band';
}

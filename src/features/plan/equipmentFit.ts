import type { Equipment, Exercise } from '../../db/schema';

/** Bodyweight exercises that hang from or push on a bar / dip station. */
const NEEDS_BAR = new Set([
  'pullup',
  'weighted_pullup',
  'hanging_knee_raise',
  'hanging_leg_raise',
  'toes_to_bar',
  'dip',
  'weighted_dip',
]);

/** Can the user do this exercise with the equipment they said they have (onboarding)? */
export function usableWith(
  ex: Pick<Exercise, 'id' | 'equipment'>,
  owned: readonly Equipment[],
): boolean {
  switch (ex.equipment) {
    case 'barbell':
      return owned.includes('barbell');
    case 'dumbbell':
      return owned.includes('dumbbells');
    case 'cable':
      return owned.includes('cables');
    case 'machine':
      return owned.includes('machines');
    case 'bodyweight':
      return NEEDS_BAR.has(ex.id) ? owned.includes('pullup_bar') : true;
    default:
      return true;
  }
}

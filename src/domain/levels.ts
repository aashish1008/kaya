import {
  LEVEL_MIN_ATTENDANCE,
  LEVEL_MIN_STALLED_LIFTS,
  LEVEL_MIN_WEEKS,
  STALLS_TO_DOUBLE,
} from './constants';
import type { ExerciseState, Level } from './progression';

export type GateCheck = {
  id: 'weeks' | 'stalls' | 'attendance' | 'form';
  label: string;
  met: boolean;
};
export type LevelGate = { next: Level | null; eligible: boolean; checks: GateCheck[] };

const NEXT: Record<Level, Level | null> = {
  beginner: 'intermediate',
  intermediate: 'advanced',
  advanced: null,
};

/** Main lifts stalled ≥ 2 sessions in a row in DOUBLE mode. */
export function stalledMainLifts(states: readonly ExerciseState[]): number {
  return states.filter((s) => s.mode === 'double' && s.consecutiveStalls >= STALLS_TO_DOUBLE)
    .length;
}

/** Sessions done / planned (0–1); 1 when nothing was planned. */
export function attendance(planned: number, done: number): number {
  return planned <= 0 ? 1 : Math.min(1, done / planned);
}

/**
 * §14 level-up gate (heuristic; the user can override): weeks at level, ≥ 2 stalled main lifts,
 * attendance ≥ 85 % over the last 6 weeks, form self-check ticked.
 */
export function levelUpGate(input: {
  level: Level;
  weeksAtLevel: number;
  mainLiftStates: readonly ExerciseState[];
  attendance6w: number;
  formChecked: boolean;
}): LevelGate {
  const next = NEXT[input.level];
  if (input.level === 'advanced') return { next, eligible: false, checks: [] };
  const minWeeks = LEVEL_MIN_WEEKS[input.level];
  const stalled = stalledMainLifts(input.mainLiftStates);
  const checks: GateCheck[] = [
    {
      id: 'weeks',
      label: `${minWeeks} weeks at this level · ${input.weeksAtLevel} so far`,
      met: input.weeksAtLevel >= minWeeks,
    },
    {
      id: 'stalls',
      label: `${LEVEL_MIN_STALLED_LIFTS} main lifts stalled twice in a row · ${stalled} so far`,
      met: stalled >= LEVEL_MIN_STALLED_LIFTS,
    },
    {
      id: 'attendance',
      label: `${Math.round(LEVEL_MIN_ATTENDANCE * 100)} % attendance over 6 weeks · now ${Math.round(input.attendance6w * 100)} %`,
      met: input.attendance6w >= LEVEL_MIN_ATTENDANCE,
    },
    { id: 'form', label: 'Form self-check done', met: input.formChecked },
  ];
  return { next, eligible: checks.every((c) => c.met), checks };
}

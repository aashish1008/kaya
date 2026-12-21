import {
  DROP_FACTOR,
  DROP_MAX_CUT,
  EPLEY_MAX_REPS,
  LINEAR_MIN_RIR,
  LINEAR_REPS_ABOVE_MIN,
  MISSES_TO_DROP,
  STALLS_TO_DOUBLE,
  WARMUP_SCHEME,
} from './constants';
import { roundToIncrement } from './rounding';

export type ProgressionMode = 'linear' | 'double';
export type Level = 'beginner' | 'intermediate' | 'advanced';

export type Prescription = {
  sets: number;
  repMin: number;
  repMax: number;
  targetRir: number;
};

/** Mirrors DATA_MODEL `exercise_state`. */
export type ExerciseState = {
  weightKg: number;
  /** Linear: reps every set must hit. Double: reps the lowest set should beat. */
  repTarget: number;
  consecutiveStalls: number;
  consecutiveMisses: number;
  mode: ProgressionMode;
};

export type WorkSet = { weightKg: number; reps: number; rir: number | null };

export type ProgressionOutcome =
  'increase' | 'progress_reps' | 'stall' | 'switch_to_double' | 'drop' | 'skipped';

export type ProgressionResult = { state: ExerciseState; outcome: ProgressionOutcome; hint: string };

export function initialState(
  p: Prescription,
  weightKg: number,
  mode: ProgressionMode,
): ExerciseState {
  return {
    weightKg,
    repTarget: mode === 'linear' ? linearRepTarget(p) : p.repMin,
    consecutiveStalls: 0,
    consecutiveMisses: 0,
    mode,
  };
}

/** Linear mode aims at a fixed rep target = repMin + 2 (capped at repMax). */
export function linearRepTarget(p: Prescription): number {
  return Math.min(p.repMax, p.repMin + LINEAR_REPS_ABOVE_MIN);
}

const kg = (n: number) => `${Number(n.toFixed(2))} kg`;
const addKg = (a: number, b: number) => Number((a + b).toFixed(3));

/**
 * §10 progression after a session. `sets` = completed work sets (warm-ups excluded).
 * RIR not logged counts as meeting the RIR condition (RIR is optional in the UI).
 * An exercise with no sets logged (skipped) leaves the state unchanged.
 */
export function progress(
  state: ExerciseState,
  p: Prescription,
  sets: readonly WorkSet[],
  incrementKg: number,
): ProgressionResult {
  if (sets.length === 0) {
    return {
      state,
      outcome: 'skipped',
      hint: `Same weight — aim for ${state.repTarget} reps on every set`,
    };
  }
  const complete = sets.length >= p.sets;
  return state.mode === 'linear'
    ? progressLinear(state, p, sets, complete, incrementKg)
    : progressDouble(state, p, sets, complete, incrementKg);
}

/**
 * §10 "−8 %" reset, rounded to the increment but kept within the 5–10 % cut from
 * RESEARCH.md. If no available load fits (e.g. 10 kg with 2.5 kg steps), keep the weight
 * and rebuild reps from repMin instead.
 */
export function dropLoad(weightKg: number, incrementKg: number): number {
  const lowest = weightKg * (1 - DROP_MAX_CUT) - 1e-9;
  const candidates = [
    roundToIncrement(weightKg * DROP_FACTOR, incrementKg),
    Math.ceil(lowest / incrementKg) * incrementKg,
  ].map((w) => Number(w.toFixed(3)));
  return candidates.find((w) => w < weightKg && w >= lowest && w >= 0) ?? weightKg;
}

function progressLinear(
  state: ExerciseState,
  p: Prescription,
  sets: readonly WorkSet[],
  complete: boolean,
  inc: number,
): ProgressionResult {
  const target = linearRepTarget(p);
  const hit =
    complete && sets.every((s) => s.reps >= target && (s.rir == null || s.rir >= LINEAR_MIN_RIR));
  if (hit) {
    const weightKg = addKg(state.weightKg, inc);
    return {
      state: { ...state, weightKg, repTarget: target, consecutiveStalls: 0, consecutiveMisses: 0 },
      outcome: 'increase',
      hint: `Add ${kg(inc)} today`,
    };
  }
  const stalls = state.consecutiveStalls + 1;
  if (stalls >= STALLS_TO_DOUBLE) {
    return {
      state: {
        ...state,
        mode: 'double',
        repTarget: p.repMin,
        consecutiveStalls: 0,
        consecutiveMisses: 0,
      },
      outcome: 'switch_to_double',
      hint: `Same weight — build reps from ${p.repMin} to ${p.repMax}`,
    };
  }
  return {
    state: { ...state, consecutiveStalls: stalls },
    outcome: 'stall',
    hint: `Same weight — hit ${target} reps on every set`,
  };
}

function progressDouble(
  state: ExerciseState,
  p: Prescription,
  sets: readonly WorkSet[],
  complete: boolean,
  inc: number,
): ProgressionResult {
  // All sets at repMax → add load. Effort at or below target RIR + 1 qualifies, and so does an
  // easier-than-target set: reps cannot go above repMax, so holding the load would stall forever.
  const topAll = complete && sets.every((s) => s.reps >= p.repMax);
  if (topAll) {
    const weightKg = addKg(state.weightKg, inc);
    return {
      state: {
        ...state,
        weightKg,
        repTarget: p.repMin,
        consecutiveStalls: 0,
        consecutiveMisses: 0,
      },
      outcome: 'increase',
      hint: `Add ${kg(inc)} today`,
    };
  }

  const missed = sets.some((s) => s.reps < p.repMin);
  const misses = missed ? state.consecutiveMisses + 1 : 0;
  if (misses >= MISSES_TO_DROP) {
    const weightKg = dropLoad(state.weightKg, inc);
    const reset = {
      ...state,
      weightKg,
      repTarget: p.repMin,
      consecutiveStalls: 0,
      consecutiveMisses: 0,
    };
    return weightKg < state.weightKg
      ? { state: reset, outcome: 'drop', hint: `Drop to ${kg(weightKg)} and rebuild` }
      : { state: reset, outcome: 'drop', hint: `Same weight — rebuild from ${p.repMin} reps` };
  }

  const lowest = lowestSet(sets) as { reps: number; index: number };
  const improved = lowest.reps >= state.repTarget;
  const repTarget = improved ? Math.min(p.repMax, lowest.reps + 1) : state.repTarget;
  return {
    state: {
      ...state,
      repTarget,
      consecutiveStalls: improved ? 0 : state.consecutiveStalls + 1,
      consecutiveMisses: misses,
    },
    outcome: improved ? 'progress_reps' : 'stall',
    hint: `Same weight — get ${repTarget} reps on set ${lowest.index + 1}`,
  };
}

function lowestSet(sets: readonly WorkSet[]): { reps: number; index: number } | null {
  let index = -1;
  for (let i = 0; i < sets.length; i++) {
    const s = sets[i] as WorkSet;
    if (index === -1 || s.reps < (sets[index] as WorkSet).reps) index = i;
  }
  return index === -1 ? null : { reps: (sets[index] as WorkSet).reps, index };
}

/** Epley estimated 1RM; only for 1–12 reps (null otherwise). */
export function e1rmEpley(weightKg: number, reps: number): number | null {
  if (reps < 1 || reps > EPLEY_MAX_REPS || weightKg <= 0) return null;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export type PrKind = 'e1rm' | 'reps_at_weight';
export type PersonalRecord = { kind: PrKind; weightKg: number; reps: number; e1rm: number | null };

/** PRs in `session` vs `history` (all earlier work sets of the same exercise). */
export function findPRs(
  history: readonly WorkSet[],
  session: readonly WorkSet[],
): PersonalRecord[] {
  const prs: PersonalRecord[] = [];
  let bestE1rm = Math.max(0, ...history.map((s) => e1rmEpley(s.weightKg, s.reps) ?? 0));
  const bestRepsAt = new Map<number, number>();
  for (const s of history)
    bestRepsAt.set(s.weightKg, Math.max(bestRepsAt.get(s.weightKg) ?? 0, s.reps));

  let topE1rm: PersonalRecord | null = null;
  for (const s of session) {
    const e = e1rmEpley(s.weightKg, s.reps);
    if (e != null && e > bestE1rm && history.length > 0) {
      bestE1rm = e;
      topE1rm = { kind: 'e1rm', weightKg: s.weightKg, reps: s.reps, e1rm: e };
    }
    const prev = bestRepsAt.get(s.weightKg);
    if (prev != null && s.reps > prev) {
      bestRepsAt.set(s.weightKg, s.reps);
      prs.push({ kind: 'reps_at_weight', weightKg: s.weightKg, reps: s.reps, e1rm: e });
    }
  }
  if (topE1rm) prs.unshift(topE1rm);
  return prs;
}

export type WarmupSet = { weightKg: number; reps: number };

/** Warm-up for the first compound: 50 % × 8, 70 % × 5, 85 % × 2, rounded to the increment. */
export function warmupSets(workWeightKg: number, incrementKg: number): WarmupSet[] {
  const out: WarmupSet[] = [];
  for (const { pct, reps } of WARMUP_SCHEME) {
    const weightKg = roundToIncrement(workWeightKg * pct, incrementKg);
    const last = out[out.length - 1];
    if (weightKg <= 0 || weightKg >= workWeightKg || (last && last.weightKg >= weightKg)) continue;
    out.push({ weightKg, reps });
  }
  return out;
}

export type RirRange = { min: number; max: number };

/**
 * §12 target RIR. Beginner: weeks 1–4 → 3–4, then 1–3. Intermediate: compounds 1–2, isolation 0–1.
 * Advanced: block goes RIR 3 → 0 across `blockWeeks`.
 */
export function targetRir(input: {
  level: Level;
  weekIndex: number;
  mechanic: 'compound' | 'isolation';
  blockWeek?: number;
  blockWeeks?: number;
}): RirRange {
  if (input.level === 'beginner')
    return input.weekIndex <= 4 ? { min: 3, max: 4 } : { min: 1, max: 3 };
  if (input.level === 'intermediate') {
    return input.mechanic === 'compound' ? { min: 1, max: 2 } : { min: 0, max: 1 };
  }
  const len = Math.max(1, input.blockWeeks ?? 4);
  const week = Math.min(len, Math.max(1, input.blockWeek ?? 1));
  const rir = len === 1 ? 0 : Math.round(3 - (3 * (week - 1)) / (len - 1));
  return { min: rir, max: rir };
}

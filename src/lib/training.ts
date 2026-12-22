import {
  e1rmEpley,
  findPRs,
  initialState,
  linearRepTarget,
  progress,
  type ExerciseState,
  type PersonalRecord,
  type Prescription,
  type ProgressionOutcome,
  type WorkSet,
} from '../domain/progression';
import type {
  Exercise,
  ExerciseSetting,
  ExerciseStateRow,
  Profile,
  ProgramExercise,
  SetLog,
} from '../db/schema';

const LOWER_BODY = new Set(['quads', 'hamstrings', 'glutes', 'calves']);

/** Smallest weight jump for an exercise, from the profile's increments. 0 = no load (bodyweight). */
export function incrementFor(
  ex: Exercise,
  profile: Pick<
    Profile,
    'db_increment_kg' | 'machine_increment_kg' | 'bb_upper_increment_kg' | 'bb_lower_increment_kg'
  >,
): number {
  if (ex.load === 'bodyweight' || ex.load === 'time') return 0;
  // Weighted dips and pull-ups add a dumbbell or plate to a belt.
  if (ex.load === 'added') return profile.db_increment_kg;
  switch (ex.equipment) {
    case 'dumbbell':
      return profile.db_increment_kg;
    case 'machine':
    case 'cable':
    case 'other':
      return profile.machine_increment_kg;
    case 'barbell':
      return LOWER_BODY.has(ex.primary_muscle)
        ? profile.bb_lower_increment_kg
        : profile.bb_upper_increment_kg;
    case 'bodyweight':
      return 0;
  }
}

/** Assisted machines: the weight is help, so progress means less of it. */
export const isAssisted = (ex: Pick<Exercise, 'load'>) => ex.load === 'assisted';
export const isTimed = (ex: Pick<Exercise, 'load'>) => ex.load === 'time';
/** Has a weight that progresses (external, added to bodyweight, or assisted help). */
export const isLoaded = (ex: Pick<Exercise, 'load'>) =>
  ex.load === 'external' || ex.load === 'added' || ex.load === 'assisted';
/** First time needs "Find your starting weight" (added weight starts at 0 kg instead). */
export const needsStartingFlow = (ex: Pick<Exercise, 'load'>) =>
  ex.load === 'external' || ex.load === 'assisted';

export function prescriptionOf(pe: ProgramExercise): Prescription {
  return { sets: pe.sets, repMin: pe.rep_min, repMax: pe.rep_max, targetRir: pe.target_rir };
}

export const toDomainState = (s: ExerciseStateRow): ExerciseState => ({
  weightKg: s.current_weight_kg,
  repTarget: s.current_rep_target,
  consecutiveStalls: s.consecutive_stalls,
  consecutiveMisses: s.consecutive_misses,
  mode: s.mode,
});

export const toStateRow = (
  exerciseId: string,
  s: ExerciseState,
): Omit<ExerciseStateRow, 'updated_at'> => ({
  exercise_id: exerciseId,
  current_weight_kg: s.weightKg,
  current_rep_target: s.repTarget,
  consecutive_stalls: s.consecutiveStalls,
  consecutive_misses: s.consecutiveMisses,
  mode: s.mode,
});

const kg = (n: number) => `${Number(n.toFixed(2))} kg`;

export type PlannedExercise = {
  programExercise: ProgramExercise;
  /** The exercise actually used (after an "always use this" swap). */
  exercise: Exercise;
  prescription: Prescription;
  incrementKg: number;
  state: ExerciseStateRow | undefined;
  setting: ExerciseSetting | undefined;
  /** First time on a loaded exercise: show "Find your starting weight". */
  needsStartingWeight: boolean;
  /** Pre-filled weight for every set (null until the starting weight is found). */
  weightKg: number | null;
  /** Pre-filled reps for set 1 (and the others). */
  reps: number;
  /** Last session's completed work sets for this exercise, in set order. */
  lastSets: SetLog[];
  hint: string;
};

/** Pre-fill one exercise of a session from its state, last session and settings. */
export function planExercise(input: {
  programExercise: ProgramExercise;
  exercise: Exercise;
  profile: Profile;
  state: ExerciseStateRow | undefined;
  setting: ExerciseSetting | undefined;
  lastSets: SetLog[];
}): PlannedExercise {
  const { programExercise: pe, exercise: ex, profile, state, setting, lastSets } = input;
  const prescription = prescriptionOf(pe);
  const incrementKg = incrementFor(ex, profile);
  const loaded = isLoaded(ex);
  const needsStartingWeight = needsStartingFlow(ex) && !state;
  // Progress is shared per exercise: keep a saved rep target inside this session's range.
  const reps = state
    ? Math.min(pe.rep_max, Math.max(pe.rep_min, state.current_rep_target))
    : pe.progression === 'linear'
      ? linearRepTarget(prescription)
      : prescription.repMin;
  const weightKg = state ? state.current_weight_kg : needsStartingFlow(ex) ? null : 0;

  let hint: string;
  if (isTimed(ex)) hint = `Hold for ${pe.rep_min}–${pe.rep_max} s with good form.`;
  else if (!loaded) hint = `Aim for ${reps} good reps on every set.`;
  else if (!state && ex.load === 'added')
    hint = `Start with bodyweight only (0 kg added) and aim for ${reps} reps on every set.`;
  else if (!state) hint = 'First time on this exercise. Find your starting weight below.';
  else hint = progressionHint(state, lastSets, incrementKg, prescription, isAssisted(ex));

  return {
    programExercise: pe,
    exercise: ex,
    prescription,
    incrementKg,
    state,
    setting,
    needsStartingWeight,
    weightKg,
    reps,
    lastSets,
    hint,
  };
}

/** Plain-language hint for today, from the stored state and last session (mockup copy style). */
export function progressionHint(
  state: ExerciseStateRow,
  lastSets: SetLog[],
  incrementKg: number,
  p: Prescription,
  assisted = false,
): string {
  const last = lastSets[0]?.weight_kg;
  const w = state.current_weight_kg;
  if (last == null)
    return `Start at ${kg(w)} and aim for ${state.current_rep_target} reps on every set.`;
  const heavier = assisted ? w < last : w > last;
  const lighter = assisted ? w > last : w < last;
  if (heavier) {
    return assisted
      ? `Last time you hit your reps on every set. Use ${kg(w)} of help today (${kg(incrementKg)} less).`
      : state.mode === 'linear'
        ? `Last time you hit ${minReps(lastSets) ?? state.current_rep_target} reps on every set. Go up to ${kg(w)} today and aim for ${state.current_rep_target} reps again.`
        : `Last time you hit ${minReps(lastSets) ?? p.repMax} reps on every set. Go up to ${kg(w)} today and work back up to ${p.repMax}.`;
  }
  if (lighter) return `Drop to ${kg(w)} today and build the reps back up.`;
  const lowest = lastSets.reduce<{ reps: number; i: number } | null>(
    (best, s, i) =>
      s.reps != null && (best == null || s.reps < best.reps) ? { reps: s.reps, i } : best,
    null,
  );
  return lowest
    ? `Same weight as last time. Try to get ${state.current_rep_target} reps on set ${lowest.i + 1}.`
    : `Same weight as last time: aim for ${state.current_rep_target} reps on every set.`;
}

const minReps = (sets: SetLog[]) =>
  sets.reduce<number | null>(
    (m, x) => (x.reps == null ? m : m == null ? x.reps : Math.min(m, x.reps)),
    null,
  );

export type ExerciseResult = {
  exerciseId: string;
  outcome: ProgressionOutcome;
  nextState: Omit<ExerciseStateRow, 'updated_at'> | null;
  hint: string;
  prs: PersonalRecord[];
  workSets: SetLog[];
};

/**
 * Progression for one exercise at Finish. `history` = earlier completed work sets (for PRs).
 * First session on a loaded exercise starts from the working weight it was done at.
 */
export function finishExercise(input: {
  planned: PlannedExercise;
  sets: SetLog[];
  history: SetLog[];
}): ExerciseResult {
  const { planned, history } = input;
  const ex = planned.exercise;
  const workSets = input.sets
    .filter((s) => s.completed === 1 && s.is_warmup === 0 && s.deleted_at == null)
    .sort((a, b) => a.set_idx - b.set_idx);
  const asWork = (s: SetLog): WorkSet => ({ weightKg: s.weight_kg, reps: s.reps ?? 0, rir: s.rir });

  if (!isLoaded(ex)) {
    return {
      exerciseId: ex.id,
      outcome: 'skipped',
      nextState: null,
      hint: planned.hint,
      prs: [],
      workSets,
    };
  }
  const mode = planned.programExercise.progression;
  // Progress from the weight actually lifted today (the lightest work set for loads, the most
  // help for assisted machines), not from the stored target: going lighter is never a "hit".
  const weights = workSets.map((s) => s.weight_kg);
  const lifted = weights.length
    ? isAssisted(ex)
      ? Math.max(...weights)
      : Math.min(...weights)
    : null;
  const stored = planned.state != null ? toDomainState(planned.state) : null;
  const start =
    stored != null
      ? lifted != null && lifted !== stored.weightKg
        ? { ...stored, weightKg: lifted }
        : stored
      : lifted != null
        ? initialState(planned.prescription, lifted, mode)
        : null;
  if (!start)
    return {
      exerciseId: ex.id,
      outcome: 'skipped',
      nextState: null,
      hint: planned.hint,
      prs: [],
      workSets,
    };

  const result = progress(start, planned.prescription, workSets.map(asWork), planned.incrementKg);
  let next = result.state;
  let hint = result.hint;
  if (isAssisted(ex)) {
    // Mirror the load change: more weight on an assisted machine means more help.
    const delta = next.weightKg - start.weightKg;
    next = { ...next, weightKg: Math.max(0, Number((start.weightKg - delta).toFixed(2))) };
    if (delta > 0) hint = `Use ${kg(next.weightKg)} of help next time`;
    if (delta < 0) hint = `Add help: ${kg(next.weightKg)} next time, and rebuild`;
  }
  const prs = isAssisted(ex) ? [] : findPRs(history.map(asWork), workSets.map(asWork));
  return {
    exerciseId: ex.id,
    outcome: result.outcome,
    nextState: toStateRow(ex.id, next),
    hint,
    prs,
    workSets,
  };
}

export type SessionTotals = { sets: number; volumeKg: number; minutes: number };

/** Workout summary totals: completed work sets, kg lifted (weight × reps), minutes. */
export function sessionTotals(sets: SetLog[], startedAt: number, endedAt: number): SessionTotals {
  const work = sets.filter((s) => s.completed === 1 && s.is_warmup === 0 && s.deleted_at == null);
  return {
    sets: work.length,
    volumeKg: Math.round(work.reduce((t, s) => t + s.weight_kg * (s.reps ?? 0), 0)),
    minutes: Math.max(1, Math.round((endedAt - startedAt) / 60000)),
  };
}

/** Best estimated 1RM per session date for the Exercise detail chart (oldest first). */
export function e1rmHistory(
  sets: SetLog[],
  dateOf: (sessionId: string) => string | undefined,
): { date: string; e1rm: number }[] {
  const best = new Map<string, number>();
  for (const s of sets) {
    // Only real work: completed, not a warm-up, not deleted (pre-filled rows never count).
    if (s.completed !== 1 || s.is_warmup === 1 || s.deleted_at != null) continue;
    const date = dateOf(s.session_id);
    const e = s.reps != null ? e1rmEpley(s.weight_kg, s.reps) : null;
    if (!date || e == null) continue;
    best.set(date, Math.max(best.get(date) ?? 0, e));
  }
  return [...best.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, e1rm]) => ({ date, e1rm }));
}

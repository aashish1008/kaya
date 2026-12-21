import {
  dropLoad,
  e1rmEpley,
  findPRs,
  initialState,
  progress,
  targetRir,
  warmupSets,
  type ExerciseState,
  type Prescription,
  type WorkSet,
} from './progression';

const P: Prescription = { sets: 3, repMin: 8, repMax: 12, targetRir: 2 };
const INC = 2.5;
const sets = (reps: number[], rir: number | null = 2, weightKg = 40): WorkSet[] =>
  reps.map((r) => ({ weightKg, reps: r, rir }));

describe('linear progression (§10)', () => {
  const start = initialState(P, 40, 'linear');

  it('rep target is repMin + 2', () => {
    expect(start.repTarget).toBe(10);
  });

  it('all sets hit the target with RIR ≥ 1 → add the increment', () => {
    expect(progress(start, P, sets([10, 10, 10]), INC)).toEqual({
      state: { ...start, weightKg: 42.5 },
      outcome: 'increase',
      hint: 'Add 2.5 kg today',
    });
  });

  it('missed reps, sets to failure or missing sets → stall', () => {
    expect(progress(start, P, sets([10, 10, 9]), INC)).toMatchObject({
      outcome: 'stall',
      hint: 'Same weight — hit 10 reps on every set',
      state: { weightKg: 40, consecutiveStalls: 1 },
    });
    expect(progress(start, P, sets([10, 10, 10], 0), INC).outcome).toBe('stall');
    expect(progress(start, P, sets([10, 10]), INC).outcome).toBe('stall');
  });

  it('RIR not logged still counts', () => {
    expect(progress(start, P, sets([10, 10, 10], null), INC).outcome).toBe('increase');
  });

  it('adds exactly one increment, even from an odd weight', () => {
    expect(progress({ ...start, weightKg: 21.25 }, P, sets([10, 10, 10]), INC).state.weightKg).toBe(
      23.75,
    );
    expect(progress({ ...start, weightKg: 22.5 }, P, sets([10, 10, 10]), 5).state.weightKg).toBe(
      27.5,
    );
  });

  it('stall → mode switch: 2 stalls switch to double progression at the same weight', () => {
    const once = progress(start, P, sets([10, 9, 9]), INC).state;
    const twice = progress(once, P, sets([10, 9, 9]), INC);
    expect(twice.outcome).toBe('switch_to_double');
    expect(twice.state).toEqual({
      weightKg: 40,
      repTarget: 8,
      consecutiveStalls: 0,
      consecutiveMisses: 0,
      mode: 'double',
    });
  });
});

describe('double progression (§10)', () => {
  const start: ExerciseState = initialState(P, 40, 'double');

  it('all sets at repMax within RIR target + 1 → add weight, reps back to repMin', () => {
    expect(progress({ ...start, repTarget: 12 }, P, sets([12, 12, 12], 3), INC)).toMatchObject({
      outcome: 'increase',
      state: { weightKg: 42.5, repTarget: 8 },
    });
  });

  it('repMax on every set but easier than target RIR still adds weight', () => {
    expect(progress({ ...start, repTarget: 12 }, P, sets([12, 12, 12], 4), INC).outcome).toBe(
      'increase',
    );
  });

  it('otherwise same weight, beat the lowest set by one rep', () => {
    const r = progress({ ...start, repTarget: 9 }, P, sets([11, 10, 9]), INC);
    expect(r).toMatchObject({
      outcome: 'progress_reps',
      hint: 'Same weight — get 10 reps on set 3',
      state: { weightKg: 40, repTarget: 10, consecutiveStalls: 0 },
    });
  });

  it('no improvement on the lowest set counts as a stall; the hint matches the stored target', () => {
    const r = progress({ ...start, repTarget: 9 }, P, sets([10, 9, 8]), INC);
    expect(r).toMatchObject({
      outcome: 'stall',
      hint: 'Same weight — get 9 reps on set 3',
      state: { consecutiveStalls: 1, repTarget: 9 },
    });
  });

  it('−8 % after two sessions with a set below repMin', () => {
    const once = progress(start, P, sets([9, 7, 6]), INC);
    expect(once.state).toMatchObject({ weightKg: 40, consecutiveMisses: 1 });
    const twice = progress(once.state, P, sets([8, 7, 6]), INC);
    expect(twice).toMatchObject({
      outcome: 'drop',
      hint: 'Drop to 37.5 kg and rebuild',
      state: { weightKg: 37.5, repTarget: 8, consecutiveMisses: 0 },
    });
  });

  it('a miss streak resets after a good session', () => {
    const once = progress(start, P, sets([9, 7, 6]), INC).state;
    const good = progress(once, P, sets([9, 9, 8]), INC).state;
    expect(good.consecutiveMisses).toBe(0);
  });

  it('the drop stays within 5–10 %; if no load fits, keep the weight and rebuild reps', () => {
    expect(dropLoad(40, 2.5)).toBe(37.5);
    expect(dropLoad(50, 2.5)).toBe(45);
    expect(dropLoad(100, 5)).toBe(90);
    expect(dropLoad(10, 2.5)).toBe(10);
    const light = { ...start, weightKg: 10, repTarget: 10, consecutiveMisses: 1 };
    expect(progress(light, P, sets([6, 6, 6], 2, 10), INC)).toMatchObject({
      outcome: 'drop',
      hint: 'Same weight — rebuild from 8 reps',
      state: { weightKg: 10, repTarget: 8, consecutiveMisses: 0 },
    });
  });

  it('a skipped exercise (no sets) changes nothing', () => {
    const before = { ...start, repTarget: 10, consecutiveStalls: 1, consecutiveMisses: 1 };
    expect(progress(before, P, [], INC)).toEqual({
      state: before,
      outcome: 'skipped',
      hint: 'Same weight — aim for 10 reps on every set',
    });
  });
});

describe('e1RM and PRs', () => {
  it('Epley for 1–12 reps only', () => {
    expect(e1rmEpley(100, 5)).toBe(116.7);
    expect(e1rmEpley(100, 13)).toBeNull();
    expect(e1rmEpley(100, 0)).toBeNull();
  });

  it('finds a new best e1RM and best reps at a weight', () => {
    const history = [
      { weightKg: 60, reps: 8, rir: 2 },
      { weightKg: 60, reps: 10, rir: 2 },
    ];
    expect(findPRs(history, [{ weightKg: 62.5, reps: 8, rir: 2 }])).toEqual([]);
    expect(findPRs(history, [{ weightKg: 60, reps: 11, rir: 1 }])).toEqual([
      { kind: 'e1rm', weightKg: 60, reps: 11, e1rm: 82 },
      { kind: 'reps_at_weight', weightKg: 60, reps: 11, e1rm: 82 },
    ]);
  });

  it('the first session is not a PR', () => {
    expect(findPRs([], [{ weightKg: 60, reps: 10, rir: 2 }])).toEqual([]);
  });
});

describe('warm-up and RIR (§12)', () => {
  it('50 % × 8, 70 % × 5, 85 % × 2, rounded to the increment', () => {
    expect(warmupSets(60, 2.5)).toEqual([
      { weightKg: 30, reps: 8 },
      { weightKg: 42.5, reps: 5 },
      { weightKg: 50, reps: 2 },
    ]);
  });

  it('drops duplicate or pointless warm-ups at light loads', () => {
    expect(warmupSets(5, 2.5)).toEqual([{ weightKg: 2.5, reps: 8 }]);
    expect(warmupSets(0, 2.5)).toEqual([]);
  });

  it('target RIR by level and week', () => {
    expect(targetRir({ level: 'beginner', weekIndex: 3, mechanic: 'compound' })).toEqual({
      min: 3,
      max: 4,
    });
    expect(targetRir({ level: 'beginner', weekIndex: 5, mechanic: 'compound' })).toEqual({
      min: 1,
      max: 3,
    });
    expect(targetRir({ level: 'intermediate', weekIndex: 20, mechanic: 'isolation' })).toEqual({
      min: 0,
      max: 1,
    });
    const block = [1, 2, 3, 4].map(
      (w) =>
        targetRir({
          level: 'advanced',
          weekIndex: 1,
          mechanic: 'compound',
          blockWeek: w,
          blockWeeks: 4,
        }).min,
    );
    expect(block).toEqual([3, 2, 1, 0]);
  });
});

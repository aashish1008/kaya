import type { Exercise, Profile, ProgramExercise, SetLog } from '../db/schema';
import { localDate } from '../domain/localDate';
import { formatElapsed, formatMinSec, adjustRest, secondsLeft, startRest } from './restTimer';
import { e1rmHistory, finishExercise, incrementFor, planExercise, sessionTotals } from './training';

const profile: Profile = {
  id: 'me',
  name: 'Me',
  birth_date: localDate('1996-06-01'),
  sex: 'male',
  height_cm: 175,
  activity_level: 2,
  diet_type: 'egg',
  training_days: 6,
  checkin_weekday: 0,
  db_increment_kg: 2.5,
  bb_upper_increment_kg: 2.5,
  bb_lower_increment_kg: 5,
  machine_increment_kg: 5,
  level: 'beginner',
  level_started_on: localDate('2026-12-14'),
  equipment: ['machines'],
  created_at: 1,
  updated_at: 1,
};

const ex = (over: Partial<Exercise>): Exercise => ({
  id: 'machine_chest_press',
  name: 'Machine chest press',
  primary_muscle: 'chest',
  secondary_muscles: ['triceps'],
  equipment: 'machine',
  mechanic: 'compound',
  easier_id: null,
  harder_id: null,
  cues: '',
  is_custom: 0,
  is_time_based: 0,
  load: 'external',
  howto: null,
  ...over,
});

const pe = (over: Partial<ProgramExercise> = {}): ProgramExercise => ({
  id: 'split_chest_tri:0',
  program_day_id: 'split_chest_tri',
  order_idx: 0,
  exercise_id: 'machine_chest_press',
  sets: 3,
  rep_min: 8,
  rep_max: 12,
  target_rir: 2,
  rest_sec: 120,
  progression: 'linear',
  is_time_based: 0,
  ...over,
});

let n = 0;
const set = (weight: number, reps: number, over: Partial<SetLog> = {}): SetLog => ({
  id: `s${n++}`,
  session_id: 'now',
  exercise_id: 'machine_chest_press',
  set_idx: n,
  is_warmup: 0,
  weight_kg: weight,
  reps,
  seconds: null,
  rir: 2,
  completed: 1,
  completed_at: n,
  deleted_at: null,
  ...over,
});

describe('weight jumps by equipment', () => {
  it('uses the profile increments', () => {
    expect(incrementFor(ex({ equipment: 'dumbbell' }), profile)).toBe(2.5);
    expect(incrementFor(ex({ equipment: 'machine' }), profile)).toBe(5);
    expect(incrementFor(ex({ equipment: 'barbell', primary_muscle: 'chest' }), profile)).toBe(2.5);
    expect(incrementFor(ex({ equipment: 'barbell', primary_muscle: 'quads' }), profile)).toBe(5);
    expect(incrementFor(ex({ equipment: 'bodyweight' }), profile)).toBe(0);
  });
});

describe('prefill', () => {
  it('first time on a loaded exercise asks for the starting weight', () => {
    const p = planExercise({
      programExercise: pe(),
      exercise: ex({}),
      profile,
      state: undefined,
      setting: undefined,
      lastSets: [],
    });
    expect(p).toMatchObject({
      needsStartingWeight: true,
      weightKg: null,
      reps: 10,
      incrementKg: 5,
    });
    expect(p.hint).toContain('Find your starting weight');
  });

  it('bodyweight and holds never ask for a weight', () => {
    const plank = planExercise({
      programExercise: pe({ rep_min: 20, rep_max: 40 }),
      exercise: ex({ id: 'plank', equipment: 'bodyweight', is_time_based: 1, load: 'time' }),
      profile,
      state: undefined,
      setting: undefined,
      lastSets: [],
    });
    expect(plank).toMatchObject({ needsStartingWeight: false, weightKg: 0 });
    expect(plank.hint).toBe('Hold for 20–40 s with good form.');
  });

  it('after a successful session: "go up" hint in the mockup wording', () => {
    const state = {
      exercise_id: 'machine_chest_press',
      current_weight_kg: 30,
      current_rep_target: 10,
      consecutive_stalls: 0,
      consecutive_misses: 0,
      mode: 'linear' as const,
      updated_at: 1,
    };
    const p = planExercise({
      programExercise: pe(),
      exercise: ex({}),
      profile,
      state,
      setting: undefined,
      lastSets: [set(25, 10), set(25, 10), set(25, 10)],
    });
    expect(p.weightKg).toBe(30);
    expect(p.hint).toBe(
      'Last time you hit 10 reps on every set. Go up to 30 kg today and aim for 10 reps again.',
    );
  });

  it('same weight: points at the weakest set', () => {
    const state = {
      exercise_id: 'x',
      current_weight_kg: 25,
      current_rep_target: 10,
      consecutive_stalls: 1,
      consecutive_misses: 0,
      mode: 'double' as const,
      updated_at: 1,
    };
    const p = planExercise({
      programExercise: pe(),
      exercise: ex({}),
      profile,
      state,
      setting: undefined,
      lastSets: [set(25, 11), set(25, 10), set(25, 9)],
    });
    expect(p.hint).toBe('Same weight as last time. Try to get 10 reps on set 3.');
  });
});

describe('finish', () => {
  it('first session: progression starts from the working weight that was found', () => {
    const p = planExercise({
      programExercise: pe(),
      exercise: ex({}),
      profile,
      state: undefined,
      setting: undefined,
      lastSets: [],
    });
    const r = finishExercise({
      planned: p,
      sets: [set(25, 10), set(25, 10), set(25, 10), set(10, 10, { is_warmup: 1 })],
      history: [],
    });
    expect(r.outcome).toBe('increase');
    expect(r.nextState).toMatchObject({ current_weight_kg: 30, mode: 'linear' });
    expect(r.workSets).toHaveLength(3);
  });

  it('assisted machines progress by using less help', () => {
    const state = {
      exercise_id: 'assisted_dip',
      current_weight_kg: 30,
      current_rep_target: 10,
      consecutive_stalls: 0,
      consecutive_misses: 0,
      mode: 'linear' as const,
      updated_at: 1,
    };
    const assisted = ex({ id: 'assisted_dip', name: 'Assisted dip', load: 'assisted' });
    const p = planExercise({
      programExercise: pe(),
      exercise: assisted,
      profile,
      state,
      setting: undefined,
      lastSets: [],
    });
    const r = finishExercise({
      planned: p,
      sets: [set(30, 10), set(30, 10), set(30, 10)],
      history: [],
    });
    expect(r.nextState?.current_weight_kg).toBe(25);
    expect(r.hint).toBe('Use 25 kg of help next time');
  });

  it('finds PRs against history', () => {
    const state = {
      exercise_id: 'x',
      current_weight_kg: 25,
      current_rep_target: 10,
      consecutive_stalls: 0,
      consecutive_misses: 0,
      mode: 'double' as const,
      updated_at: 1,
    };
    const p = planExercise({
      programExercise: pe({ progression: 'double' }),
      exercise: ex({}),
      profile,
      state,
      setting: undefined,
      lastSets: [],
    });
    const r = finishExercise({
      planned: p,
      sets: [set(25, 12)],
      history: [set(25, 10, { session_id: 'old' })],
    });
    expect(r.prs.map((x) => x.kind)).toEqual(['e1rm', 'reps_at_weight']);
  });

  it('totals, e1RM history and the starting-weight ramp', () => {
    const sets = [
      set(25, 10),
      set(25, 9),
      set(10, 8, { is_warmup: 1 }),
      set(25, 8, { completed: 0 }),
    ];
    expect(sessionTotals(sets, 0, 48 * 60000)).toEqual({ sets: 2, volumeKg: 475, minutes: 48 });
    expect(
      e1rmHistory(
        [set(25, 10, { session_id: 'a' }), set(27.5, 8, { session_id: 'b' })],
        (id) => ({ a: '2026-12-14', b: '2026-12-21' })[id],
      ),
    ).toEqual([
      { date: '2026-12-14', e1rm: 33.3 },
      { date: '2026-12-21', e1rm: 34.8 },
    ]);
  });
});

describe('rest timer (stored end time)', () => {
  it('counts down from the end time, survives backgrounding, ±15 s', () => {
    const t = startRest('s', 'e', 120, 1_000_000);
    expect(secondsLeft(t, 1_000_000)).toBe(120);
    expect(secondsLeft(t, 1_000_000 + 95_500)).toBe(25);
    expect(secondsLeft(t, 1_000_000 + 999_999)).toBe(0);
    expect(secondsLeft(adjustRest(t, 15, 1_000_000), 1_000_000)).toBe(135);
    expect(secondsLeft(adjustRest(t, -300, 1_000_000), 1_000_000)).toBe(0);
    expect(formatMinSec(84)).toBe('1:24');
    expect(formatElapsed((18 * 60 + 42) * 1000)).toBe('18:42');
    expect(formatElapsed(3725_000)).toBe('1:02:05');
  });
});

describe('load types (domain review)', () => {
  it("captain's chair and ab wheel are bodyweight: no starting weight", () => {
    const chair = ex({
      id: 'captains_chair_knee_raise',
      equipment: 'machine',
      load: 'bodyweight',
      primary_muscle: 'abs',
    });
    const p = planExercise({
      programExercise: pe(),
      exercise: chair,
      profile,
      state: undefined,
      setting: undefined,
      lastSets: [],
    });
    expect(p).toMatchObject({ needsStartingWeight: false, weightKg: 0, incrementKg: 0 });
    expect(finishExercise({ planned: p, sets: [set(0, 12)], history: [] }).nextState).toBeNull();
  });

  it('weighted dip starts at 0 kg added and steps up by the dumbbell jump', () => {
    const wd = ex({ id: 'weighted_dip', equipment: 'bodyweight', load: 'added' });
    const p = planExercise({
      programExercise: pe(),
      exercise: wd,
      profile,
      state: undefined,
      setting: undefined,
      lastSets: [],
    });
    expect(p).toMatchObject({ needsStartingWeight: false, weightKg: 0, incrementKg: 2.5 });
    expect(p.hint).toContain('0 kg added');
    const r = finishExercise({
      planned: p,
      sets: [set(0, 10), set(0, 10), set(0, 10)],
      history: [],
    });
    expect(r.nextState?.current_weight_kg).toBe(2.5);
  });

  it('assisted machines ask for a starting setting too', () => {
    const ad = ex({ id: 'assisted_dip', load: 'assisted' });
    expect(
      planExercise({
        programExercise: pe(),
        exercise: ad,
        profile,
        state: undefined,
        setting: undefined,
        lastSets: [],
      }).needsStartingWeight,
    ).toBe(true);
  });

  it('going lighter than the target is never counted as a hit', () => {
    const state = {
      exercise_id: 'x',
      current_weight_kg: 40,
      current_rep_target: 10,
      consecutive_stalls: 0,
      consecutive_misses: 0,
      mode: 'linear' as const,
      updated_at: 1,
    };
    const p = planExercise({
      programExercise: pe(),
      exercise: ex({}),
      profile,
      state,
      setting: undefined,
      lastSets: [],
    });
    const r = finishExercise({
      planned: p,
      sets: [set(35, 10), set(35, 10), set(35, 10)],
      history: [],
    });
    expect(r.nextState?.current_weight_kg).toBe(40); // 35 + 5, not 40 + 5
  });

  it('the e1RM chart ignores warm-ups, unticked and deleted rows', () => {
    const rows = [
      set(25, 10, { session_id: 'a' }),
      set(60, 10, { session_id: 'a', completed: 0 }),
      set(60, 10, { session_id: 'a', is_warmup: 1 }),
      set(60, 10, { session_id: 'a', deleted_at: 5 }),
    ];
    expect(e1rmHistory(rows, () => '2026-12-21')).toEqual([{ date: '2026-12-21', e1rm: 33.3 }]);
  });
});

describe('shared progress across sessions', () => {
  it("a saved rep target stays inside this session's rep range", () => {
    const state = {
      exercise_id: 'bb_bench_press',
      current_weight_kg: 50,
      current_rep_target: 10,
      consecutive_stalls: 0,
      consecutive_misses: 0,
      mode: 'linear' as const,
      updated_at: 1,
    };
    const p = planExercise({
      programExercise: pe({ rep_min: 5, rep_max: 8 }),
      exercise: ex({ id: 'bb_bench_press', equipment: 'barbell' }),
      profile,
      state,
      setting: undefined,
      lastSets: [],
    });
    expect(p.reps).toBe(8);
  });
});

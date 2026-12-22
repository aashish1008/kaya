import { defaultPrescription, plannedVolume, removalWarnings } from './prescription';

const ex = (
  mechanic: 'compound' | 'isolation',
  primary_muscle: Parameters<typeof defaultPrescription>[0]['primary_muscle'],
  is_time_based: 0 | 1 = 0,
) => ({ mechanic, primary_muscle, is_time_based });

describe('defaults for an exercise the user adds (§12)', () => {
  it('pec_deck at beginner gives 3 × 10–15, rest 75, double', () => {
    expect(defaultPrescription(ex('isolation', 'chest'), 'beginner')).toEqual({
      sets: 3,
      rep_min: 10,
      rep_max: 15,
      target_rir: 2,
      rest_sec: 75,
      progression: 'double',
      is_time_based: 0,
    });
  });

  it('bb_bench_press at beginner gives 3 × 6–10, rest 120, linear', () => {
    expect(defaultPrescription(ex('compound', 'chest'), 'beginner')).toMatchObject({
      sets: 3,
      rep_min: 6,
      rep_max: 10,
      rest_sec: 120,
      progression: 'linear',
    });
    expect(defaultPrescription(ex('compound', 'chest'), 'intermediate').progression).toBe('double');
  });

  it('cable_curl gives 2 × 10–15, rest 60', () => {
    expect(defaultPrescription(ex('isolation', 'biceps'), 'beginner')).toMatchObject({
      sets: 2,
      rep_min: 10,
      rep_max: 15,
      rest_sec: 60,
    });
  });

  it('plank (time) gives 3 × 20–60 s', () => {
    expect(defaultPrescription(ex('isolation', 'abs', 1), 'beginner')).toMatchObject({
      sets: 3,
      rep_min: 20,
      rep_max: 60,
      rest_sec: 60,
      is_time_based: 1,
    });
    expect(defaultPrescription(ex('isolation', 'abs'), 'beginner')).toMatchObject({
      rep_min: 10,
      rep_max: 20,
    });
  });
});

const bench = { primary: 'chest' as const, secondary: ['triceps', 'front_delts'] as const };
const fly = { primary: 'chest' as const, secondary: [] as const };
const curl = { primary: 'biceps' as const, secondary: [] as const };

describe('planned weekly volume (§11)', () => {
  it('counts secondary as 0.5 and doubles a twice-a-week day', () => {
    expect(
      plannedVolume([
        { sets: 3, muscles: bench, times: 2 },
        { sets: 2, muscles: fly, times: 1 },
      ]),
    ).toEqual({ chest: 8, triceps: 3, front_delts: 3 });
  });
});

describe('warning when a removal leaves a muscle short', () => {
  it('removing pec_deck 3 sets from 7 chest warns chest 4 of 6–10', () => {
    expect(removalWarnings({ chest: 7 }, { sets: 3, muscles: fly, times: 1 }, 'beginner')).toEqual([
      { muscle: 'chest', sets: 4, band: { min: 6, max: 10 } },
    ]);
  });

  it('removing an arm exercise that keeps biceps in band warns nothing', () => {
    expect(
      removalWarnings({ biceps: 9 }, { sets: 2, muscles: curl, times: 1 }, 'beginner'),
    ).toEqual([]);
  });

  it('a muscle already below its band does not warn again', () => {
    expect(
      removalWarnings({ biceps: 5 }, { sets: 1, muscles: curl, times: 1 }, 'beginner'),
    ).toEqual([]);
  });
});

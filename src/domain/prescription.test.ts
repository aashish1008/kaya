import { defaultPrescription, plannedVolume, removalWarnings } from './prescription';

type In = Parameters<typeof defaultPrescription>[0];
const ex = (
  mechanic: In['mechanic'],
  primary_muscle: In['primary_muscle'],
  is_time_based: 0 | 1 = 0,
  more: Partial<In> = {},
): In => ({
  mechanic,
  primary_muscle,
  is_time_based,
  load: is_time_based ? 'time' : 'external',
  equipment: 'machine',
  ...more,
});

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

  it('machine_chest_press at beginner gives 3 × 6–10, rest 120, linear', () => {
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

  it('plank (time) gives 3 × 20–40 s; rep abs 8–15', () => {
    expect(defaultPrescription(ex('isolation', 'abs', 1), 'beginner')).toMatchObject({
      sets: 3,
      rep_min: 20,
      rep_max: 40,
      rest_sec: 60,
      is_time_based: 1,
    });
    expect(defaultPrescription(ex('isolation', 'abs'), 'beginner')).toMatchObject({
      rep_min: 8,
      rep_max: 15,
    });
    expect(defaultPrescription(ex('isolation', 'abs', 1), 'beginner').rep_max).toBe(40);
  });

  it('barbell compounds get 3 × 5–8 and 3 min rest', () => {
    expect(
      defaultPrescription(ex('compound', 'quads', 0, { equipment: 'barbell' }), 'beginner'),
    ).toMatchObject({ rep_min: 5, rep_max: 8, rest_sec: 180, progression: 'linear' });
  });

  it('leg compounds on machines and dumbbells rest 150 s', () => {
    expect(defaultPrescription(ex('compound', 'quads'), 'beginner').rest_sec).toBe(150);
    expect(defaultPrescription(ex('compound', 'hamstrings'), 'beginner').rest_sec).toBe(150);
  });

  it('bodyweight, added-weight and assisted compounds use double progression', () => {
    for (const load of ['bodyweight', 'added', 'assisted'] as const) {
      expect(defaultPrescription(ex('compound', 'back', 0, { load }), 'beginner').progression).toBe(
        'double',
      );
    }
  });

  it('rear delts 3 × 15–20 and side delts 3 × 12–20, rest 60', () => {
    expect(defaultPrescription(ex('isolation', 'rear_delts'), 'beginner')).toMatchObject({
      sets: 3,
      rep_min: 15,
      rep_max: 20,
      rest_sec: 60,
    });
    expect(defaultPrescription(ex('isolation', 'side_delts'), 'beginner')).toMatchObject({
      rep_min: 12,
      rep_max: 20,
      rest_sec: 60,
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

  it('removing two exercises at once adds up their sets: each alone is fine, both together warn', () => {
    const two = { sets: 2, muscles: fly, times: 1 };
    expect(removalWarnings({ chest: 9 }, two, 'beginner')).toEqual([]);
    expect(removalWarnings({ chest: 9 }, [two, two], 'beginner')).toEqual([
      { muscle: 'chest', sets: 5, band: { min: 6, max: 10 } },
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

describe('removal warning edges', () => {
  const benchM = { primary: 'chest' as const, secondary: ['triceps'] as const };
  it('warns through a secondary muscle and for two muscles at once', () => {
    expect(
      removalWarnings(
        { chest: 6, triceps: 6.5 },
        { sets: 2, muscles: benchM, times: 1 },
        'beginner',
      ),
    ).toEqual([
      { muscle: 'chest', sets: 4, band: { min: 6, max: 10 } },
      { muscle: 'triceps', sets: 5.5, band: { min: 6, max: 10 } },
    ]);
  });
  it('landing exactly on the band minimum does not warn', () => {
    expect(removalWarnings({ chest: 9 }, { sets: 3, muscles: fly, times: 1 }, 'beginner')).toEqual(
      [],
    );
  });
  it('a day that occurs twice removes twice the sets', () => {
    expect(removalWarnings({ chest: 10 }, { sets: 3, muscles: fly, times: 2 }, 'beginner')).toEqual(
      [{ muscle: 'chest', sets: 4, band: { min: 6, max: 10 } }],
    );
  });
  it('beginner abs follow the band (3–6), not a 4-set line', () => {
    const abs = { primary: 'abs' as const, secondary: [] as const };
    expect(removalWarnings({ abs: 5 }, { sets: 1.5, muscles: abs, times: 1 }, 'beginner')).toEqual(
      [],
    );
  });
});

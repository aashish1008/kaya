import { beginnerDeloadReasons, deloadPrescription, scheduledDeload } from './deload';
import { attendance, levelUpGate } from './levels';
import { initialState } from './progression';
import { volumeBand, volumeStatus, weeklyVolume, type ExerciseMuscles } from './volume';

describe('weekly volume (§11)', () => {
  const muscles = new Map<string, ExerciseMuscles>([
    ['machine_chest_press', { primary: 'chest', secondary: ['triceps', 'front_delts'] }],
  ]);

  it('1 set for the primary muscle, 0.5 for each secondary; skips warm-ups and unfinished sets', () => {
    const sets = [
      ...Array.from({ length: 3 }, () => ({
        exerciseId: 'machine_chest_press',
        isWarmup: false,
        completed: true,
      })),
      { exerciseId: 'machine_chest_press', isWarmup: true, completed: true },
      { exerciseId: 'machine_chest_press', isWarmup: false, completed: false },
      { exerciseId: 'unknown', isWarmup: false, completed: true },
    ];
    expect(weeklyVolume(sets, muscles)).toEqual({ chest: 3, triceps: 1.5, front_delts: 1.5 });
  });

  it('bands by level and priority muscle', () => {
    expect(volumeBand('beginner', 'chest')).toEqual({ min: 6, max: 10 });
    expect(volumeBand('beginner', 'abs')).toEqual({ min: 3, max: 6 });
    expect(volumeBand('intermediate', 'triceps')).toEqual({ min: 12, max: 16 });
    expect(volumeBand('intermediate', 'quads')).toEqual({ min: 10, max: 16 });
    expect(volumeBand('advanced', 'back')).toEqual({ min: 8, max: 12 });
  });

  it('warns under 4 and flags over 25', () => {
    const band = volumeBand('beginner', 'chest');
    expect(volumeStatus(3, band)).toBe('very_low');
    expect(volumeStatus(5, band)).toBe('below');
    expect(volumeStatus(8, band)).toBe('in_band');
    expect(volumeStatus(15, band)).toBe('above');
    expect(volumeStatus(26, band)).toBe('very_high');
  });
});

describe('deload (§13)', () => {
  it('beginner: e1RM falling 2 sessions in a row, or flagged pain/sleep', () => {
    expect(
      beginnerDeloadReasons({ e1rmsByLift: [[100, 98, 97]], jointPain: false, poorSleep: false }),
    ).toEqual(['e1rm_falling']);
    expect(
      beginnerDeloadReasons({
        e1rmsByLift: [[100, 98, 99], [50]],
        jointPain: false,
        poorSleep: false,
      }),
    ).toEqual([]);
    expect(beginnerDeloadReasons({ e1rmsByLift: [], jointPain: true, poorSleep: true })).toEqual([
      'joint_pain',
      'poor_sleep',
    ]);
  });

  it('scheduled every 5–6 weeks (intermediate), 4–6 (advanced); never for beginners', () => {
    expect(scheduledDeload('beginner', 10)).toBe('none');
    expect(scheduledDeload('intermediate', 4)).toBe('none');
    expect(scheduledDeload('intermediate', 5)).toBe('suggest');
    expect(scheduledDeload('intermediate', 6)).toBe('due');
    expect(scheduledDeload('advanced', 4)).toBe('suggest');
  });

  it('half the sets rounded up, same load or −10 %, RIR 3–4', () => {
    expect(deloadPrescription({ sets: 3, repMin: 8, repMax: 12, targetRir: 2 }, 40, 2.5)).toEqual({
      sets: 2,
      weightKg: 40,
      lighterWeightKg: 35,
      rir: { min: 3, max: 4 },
    });
  });
});

describe('level-up gate (§14)', () => {
  const stalled = {
    ...initialState({ sets: 3, repMin: 8, repMax: 12, targetRir: 2 }, 40, 'double'),
    consecutiveStalls: 2,
  };

  it('eligible when every check passes', () => {
    const gate = levelUpGate({
      level: 'beginner',
      weeksAtLevel: 12,
      mainLiftStates: [stalled, stalled],
      attendance6w: 0.9,
      formChecked: true,
    });
    expect(gate.eligible).toBe(true);
    expect(gate.next).toBe('intermediate');
  });

  it('lists what is missing', () => {
    const gate = levelUpGate({
      level: 'beginner',
      weeksAtLevel: 8,
      mainLiftStates: [stalled],
      attendance6w: attendance(20, 16),
      formChecked: false,
    });
    expect(gate.eligible).toBe(false);
    expect(gate.checks.filter((c) => !c.met).map((c) => c.id)).toEqual([
      'weeks',
      'stalls',
      'attendance',
      'form',
    ]);
  });

  it('advanced is the top level', () => {
    expect(
      levelUpGate({
        level: 'advanced',
        weeksAtLevel: 100,
        mainLiftStates: [],
        attendance6w: 1,
        formChecked: true,
      }),
    ).toEqual({
      next: null,
      eligible: false,
      checks: [],
    });
  });

  it('attendance with nothing planned is 100 %', () => {
    expect(attendance(0, 0)).toBe(1);
  });
});

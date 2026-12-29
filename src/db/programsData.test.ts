import exercisesJson from '../../data/exercises.json';
import programsJson from '../../data/programs.json';
import { plannedVolume } from '../domain/prescription';
import type { Muscle } from '../domain/volume';

type Ex = { exercise_id: string; sets: number };
const beginner = programsJson.programs.find((p) => p.id === 'beginner_alt')!;
const day = (id: string) => beginner.days.find((d) => d.id === id)!.exercises as Ex[];
const byId = new Map(exercisesJson.exercises.map((e) => [e.id, e]));
const abs = (id: string) =>
  day(id)
    .filter((e) => byId.get(e.exercise_id)?.primary_muscle === 'abs')
    .map((e) => [e.exercise_id, e.sets]);

describe('beginner program: ab variety (v1.2.0)', () => {
  it('each full-body day has three ab exercises at two sets', () => {
    expect(abs('fb_a')).toEqual([
      ['plank', 2],
      ['reverse_crunch', 2],
      ['pallof_press', 2],
    ]);
    expect(abs('fb_b')).toEqual([
      ['captains_chair_knee_raise', 2],
      ['dead_bug', 2],
      ['side_plank', 2],
    ]);
    expect(abs('cardio_core')).toEqual([
      ['crunch', 1],
      ['side_plank', 1],
    ]);
    expect(abs('arms_abs_light')).toEqual([['cable_crunch', 2]]);
  });

  it('a full-body week keeps the same 24 ab sets, under the very-high flag', () => {
    const times: Record<string, number> = { fb_a: 2, fb_b: 1, cardio_core: 2, arms_abs_light: 1 };
    const entries = Object.entries(times).flatMap(([id, n]) =>
      day(id).map((e) => {
        const x = byId.get(e.exercise_id)!;
        return {
          sets: e.sets,
          times: n,
          muscles: {
            primary: x.primary_muscle as Muscle,
            secondary: x.secondary_muscles as Muscle[],
          },
        };
      }),
    );
    expect(plannedVolume(entries).abs).toBe(24);
  });
});

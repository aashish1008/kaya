import exercisesJson from '../../../data/exercises.json';
import { MOTIONS, motionJoints } from './motions';
import { LEN, blend, joints, repProgress } from './rig';

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe('exercise animations', () => {
  it('every exercise in the library has a motion', () => {
    const ids = exercisesJson.exercises.map((e) => e.id);
    expect(ids.filter((id) => !MOTIONS[id])).toEqual([]);
    expect(Object.keys(MOTIONS).filter((id) => !ids.includes(id))).toEqual([]);
  });

  it('limbs keep their length through the whole rep', () => {
    for (const [id, m] of Object.entries(MOTIONS)) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const j = joints(blend(m.start, m.finish, t));
        expect(dist(j.hip, j.shoulder), id).toBeCloseTo(LEN.torso, 5);
        expect(dist(j.shoulder, j.elbow), id).toBeCloseTo(LEN.upper, 5);
        expect(dist(j.elbow, j.hand), id).toBeCloseTo(LEN.lower, 5);
        expect(dist(j.hip, j.knee), id).toBeCloseTo(LEN.thigh, 5);
        expect(dist(j.knee, j.ankle), id).toBeCloseTo(LEN.shin, 5);
      }
    }
  });

  it('figures stay inside the picture and above the floor', () => {
    for (const [id, m] of Object.entries(MOTIONS)) {
      if (m.view === 'front') continue;
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const j = motionJoints(m, t);
        for (const p of [j.head, j.hand, j.farHand, j.ankle, j.toe, j.knee]) {
          expect(p.x, `${id} x`).toBeGreaterThanOrEqual(-2);
          expect(p.x, `${id} x`).toBeLessThanOrEqual(202);
          expect(p.y, `${id} y`).toBeLessThanOrEqual(m.noFloor ? 165 : 153);
        }
      }
    }
  });

  it('push-ups keep the hands on the floor at the bottom and the top', () => {
    for (const id of ['pushup', 'knee_pushup']) {
      const m = MOTIONS[id]!;
      for (const t of [0, 0.5, 1])
        expect(motionJoints(m, t).hand.y, `${id} ${t}`).toBeLessThanOrEqual(151);
      expect(motionJoints(m, 0).hand.y).toBeCloseTo(150, 0);
      expect(motionJoints(m, 1).hand.y).toBeCloseTo(150, 0);
    }
  });

  it('pull-ups keep the hands on the bar', () => {
    for (const id of ['pullup', 'dip', 'hanging_knee_raise']) {
      const m = MOTIONS[id]!;
      const a = motionJoints(m, 0).hand;
      for (const t of [0.5, 1]) {
        expect(motionJoints(m, t).hand.x, id).toBeCloseTo(a.x, 5);
        expect(motionJoints(m, t).hand.y, id).toBeCloseTo(a.y, 5);
      }
    }
  });

  it('a rep goes up in about 1 s, pauses, and comes down over about 2 s', () => {
    expect(repProgress(0)).toBe(0);
    expect(repProgress(1000)).toBe(1); // top after 1 s
    expect(repProgress(1300)).toBe(1); // short pause
    expect(repProgress(2400)).toBeGreaterThan(0.4); // still lowering at 2.4 s
    expect(repProgress(3400)).toBe(0); // down by 3.4 s
    expect(repProgress(4000)).toBe(0); // next rep
  });
});

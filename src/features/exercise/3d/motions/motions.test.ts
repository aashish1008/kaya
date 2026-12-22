/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import exercisesJson from '../../../../../data/exercises.json';
import { buildEquipment } from '../equipment';
import type { Pose, Side, V3 } from '../types';
import { BODY, rel, shoulder } from './body';
import { MOTIONS3D } from './index';

const zones = JSON.parse(
  readFileSync(resolve(__dirname, '../../../../../public/models/man.zones.json'), 'utf8'),
) as { regions: Record<string, unknown> };
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hipJoint = (p: Pose, side: Side) =>
  rel(p.hip, p.spine, p.facing, side, [0, -0.01, BODY.hipOut]);

describe('3D motions', () => {
  it('every exercise in the library has a 3D motion', () => {
    const ids = exercisesJson.exercises.map((e) => e.id);
    expect(ids.filter((id) => !MOTIONS3D[id])).toEqual([]);
    expect(Object.keys(MOTIONS3D).filter((id) => !ids.includes(id))).toEqual([]);
  });

  it("every motion's equipment builds", () => {
    for (const [id, m] of Object.entries(MOTIONS3D)) {
      expect(() => buildEquipment(m.equipment), id).not.toThrow();
    }
  });

  it("every exercise's muscles have an outline on the model", () => {
    for (const e of exercisesJson.exercises) {
      for (const m of [e.primary_muscle, ...e.secondary_muscles]) {
        expect(zones.regions[m], `${e.id}: ${m}`).toBeDefined();
      }
    }
  });

  it('hands and feet are within reach at the start and the finish', () => {
    const tooFar: string[] = [];
    for (const [id, m] of Object.entries(MOTIONS3D)) {
      for (const [which, p] of [
        ['start', m.start],
        ['finish', m.finish],
      ] as const) {
        for (const side of ['l', 'r'] as const) {
          const arm = dist(shoulder(p.hip, p.spine, p.facing, side), p.hands[side]);
          const leg = dist(hipJoint(p, side), p.feet[side]);
          if (arm > BODY.arm + 0.04) tooFar.push(`${id} ${which} ${side} hand ${arm.toFixed(2)}`);
          if (leg > BODY.leg + 0.04) tooFar.push(`${id} ${which} ${side} foot ${leg.toFixed(2)}`);
        }
      }
    }
    expect(tooFar).toEqual([]);
  });
});

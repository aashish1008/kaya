/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import exercisesJson from '../../../../../data/exercises.json';
import { buildEquipment } from '../equipment';
import { motionPose, solveTwoBone } from '../pose';
import * as THREE from 'three';
import type { Pose, Side, V3 } from '../types';
import { BODY, axes, rel, shoulder } from './body';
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

  // ---- Accuracy review (v1.2.0): the paths between start and finish -------------------------
  const sh = (p: Pose, side: Side) => shoulder(p.hip, p.spine, p.facing, side);
  const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const len = (a: V3) => Math.hypot(...a);
  const TS = [0.25, 0.5, 0.75];

  it('flies and raises sweep in an arc: the arm stays as long mid-rep as at the ends', () => {
    const bent: string[] = [];
    for (const id of [
      'pec_deck',
      'reverse_pec_deck',
      'cable_fly',
      'db_fly',
      'db_lateral_raise',
      'cable_lateral_raise',
      'leanaway_lateral_raise',
    ]) {
      const m = MOTIONS3D[id]!;
      for (const side of ['l', 'r'] as const) {
        const ends = Math.min(
          dist(sh(m.start, side), m.start.hands[side]),
          dist(sh(m.finish, side), m.finish.hands[side]),
        );
        for (const t of TS) {
          const p = motionPose(m, t);
          const r = dist(sh(p, side), p.hands[side]);
          if (r < ends - 0.02)
            bent.push(`${id} ${side} t=${t} ${r.toFixed(2)} < ${ends.toFixed(2)}`);
        }
      }
    }
    expect(bent).toEqual([]);
  });

  it('curls and extensions: the solved elbow stays within 3 cm through the rep', () => {
    const drift: string[] = [];
    for (const id of ['incline_db_curl', 'bayesian_cable_curl', 'rope_pushdown', 'skull_crusher']) {
      const m = MOTIONS3D[id]!;
      const side = 'l' as const;
      const elbows = [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const p = motionPose(m, t);
        return solveTwoBone(
          new THREE.Vector3(...sh(p, side)),
          BODY.upperArm,
          BODY.arm - BODY.upperArm,
          new THREE.Vector3(...p.hands[side]),
          new THREE.Vector3(...(p.elbows ?? [0.6, -0.3, -0.7])),
        );
      });
      const worst = Math.max(...elbows.map((e) => e.distanceTo(elbows[0]!)));
      // A 99.6 %-straight arm still sits its elbow ~2 cm off the line; was 7–12 cm before.
      if (worst > 0.03) drift.push(`${id} ${(worst * 100).toFixed(1)} cm`);
    }
    expect(drift).toEqual([]);
  });

  it('no foot goes below the floor at any point of any rep', () => {
    const low: string[] = [];
    for (const [id, m] of Object.entries(MOTIONS3D)) {
      for (let k = 0; k <= 20; k++) {
        const p = motionPose(m, k / 20);
        for (const side of ['l', 'r'] as const)
          // An ankle joint is never under 4 cm, even lying on its side.
          if (p.feet[side][1] < 0.04) low.push(`${id} t=${k / 20} ${side}`);
      }
      if (m.via) expect(m.via.t > 0 && m.via.t < 1, id).toBe(true);
    }
    expect(low).toEqual([]);
  });

  it('curls and extensions turn around a still elbow', () => {
    const moved: string[] = [];
    for (const id of ['incline_db_curl', 'bayesian_cable_curl', 'rope_pushdown', 'skull_crusher']) {
      const m = MOTIONS3D[id]!;
      for (const side of ['l', 'r'] as const) {
        // The elbow sits one upper arm down the straighter arm, and stays there.
        const [a, b] = [m.start, m.finish];
        const straight =
          dist(sh(a, side), a.hands[side]) >= dist(sh(b, side), b.hands[side]) ? a : b;
        const u = sub(straight.hands[side], sh(straight, side));
        const e: V3 = [
          (u[0] / len(u)) * BODY.upperArm,
          (u[1] / len(u)) * BODY.upperArm,
          (u[2] / len(u)) * BODY.upperArm,
        ];
        const fore = (p: Pose) =>
          dist(p.hands[side], [
            sh(p, side)[0] + e[0],
            sh(p, side)[1] + e[1],
            sh(p, side)[2] + e[2],
          ]);
        const fa = fore(a);
        const fb = fore(b);
        for (const t of TS) {
          const want = fa + (fb - fa) * t;
          const got = fore(motionPose(m, t));
          if (Math.abs(got - want) > 0.02)
            moved.push(`${id} ${side} t=${t} ${got.toFixed(2)} vs ${want.toFixed(2)}`);
        }
      }
    }
    expect(moved).toEqual([]);
  });

  it('curls and extensions: the bent end is one forearm from the still elbow', () => {
    const off: string[] = [];
    for (const id of ['incline_db_curl', 'bayesian_cable_curl', 'rope_pushdown', 'skull_crusher']) {
      const m = MOTIONS3D[id]!;
      for (const side of ['l', 'r'] as const) {
        if (dist(m.start.hands[side], m.finish.hands[side]) < 0.05) continue; // the resting arm
        const reach = (p: Pose) => dist(sh(p, side), p.hands[side]);
        const straight = reach(m.start) >= reach(m.finish) ? m.start : m.finish;
        const bent = straight === m.start ? m.finish : m.start;
        const u = sub(straight.hands[side], sh(straight, side));
        const s = sh(bent, side);
        const elbow: V3 = [
          s[0] + (u[0] / len(u)) * BODY.upperArm,
          s[1] + (u[1] / len(u)) * BODY.upperArm,
          s[2] + (u[2] / len(u)) * BODY.upperArm,
        ];
        const fore = dist(elbow, bent.hands[side]);
        if (Math.abs(fore - (BODY.arm - BODY.upperArm)) > 0.01)
          off.push(`${id} ${side} ${fore.toFixed(3)}`);
      }
    }
    expect(off).toEqual([]);
  });

  it('a hanging leg raise keeps the legs straight, swinging from the hip', () => {
    const m = MOTIONS3D.hanging_leg_raise!;
    for (const side of ['l', 'r'] as const) {
      const ends = Math.min(
        dist(hipJoint(m.start, side), m.start.feet[side]),
        dist(hipJoint(m.finish, side), m.finish.feet[side]),
      );
      for (const t of TS) {
        const p = motionPose(m, t);
        expect(dist(hipJoint(p, side), p.feet[side]), `t=${t}`).toBeGreaterThan(ends - 0.02);
      }
    }
  });

  it('front squat: the bar rests on the shoulders with the elbows forward, top and bottom', () => {
    const m = MOTIONS3D.front_squat!;
    for (const p of [m.start, m.finish]) {
      const s = sh(p, 'l');
      const pole = p.elbows ?? [1, -0.5, -0.2];
      const elbow = solveTwoBone(
        new THREE.Vector3(...s),
        BODY.upperArm,
        BODY.arm - BODY.upperArm,
        new THREE.Vector3(...p.hands.l),
        new THREE.Vector3(...pole),
      );
      const fwd = axes(p.spine, p.facing).fwd;
      const ahead =
        (elbow.x - s[0]) * fwd[0] + (elbow.y - s[1]) * fwd[1] + (elbow.z - s[2]) * fwd[2];
      expect(ahead).toBeGreaterThan(0.15); // upper arm points forward, not the hand
      expect(dist(s, p.hands.l)).toBeLessThan(0.25); // hand at the shoulder
    }
  });

  it('walking lunge steps: feet together at the start, the front foot lifts on the way', () => {
    const m = MOTIONS3D.walking_lunge!;
    expect(Math.abs(m.start.feet.l[2] - m.start.feet.r[2])).toBeLessThan(0.1);
    const lift = Math.max(...[0.2, 0.3, 0.4, 0.5].map((t) => motionPose(m, t).feet.l[1]));
    expect(lift).toBeGreaterThan(BODY.ankle + 0.08);
    expect(m.finish.feet.l[2] - m.finish.feet.r[2]).toBeGreaterThan(0.6); // a real lunge stride
  });

  it('cable crunch curls well down, not just a lean', () => {
    const s = MOTIONS3D.cable_crunch!.finish.spine;
    const fromUpright = (Math.acos(s[1] / len(s)) * 180) / Math.PI;
    expect(fromUpright).toBeGreaterThan(55);
  });
});

import { LAYOUT } from '../equipment/gym';
import type { CameraSpec } from '../scene';
import type { EquipmentSpec, Motion3D, Pose, V3 } from '../types';
import {
  BODY,
  CAM,
  FORWARD,
  UP,
  add,
  deg,
  feet,
  floorBack,
  hands,
  hanging,
  prone,
  seated,
  shoulder,
  standing,
} from './body';

const m = (
  equipment: EquipmentSpec[],
  camera: CameraSpec,
  start: Pose,
  finish: Pose,
  more: Partial<Motion3D> = {},
): Motion3D => ({ equipment, camera, start, finish, ...more });

/** Arms hanging straight down (in the world) from the shoulders, holding weights. */
const hangArms = (p: Pose, fwd = 0.04): Pose => ({
  ...p,
  hands: {
    l: add(shoulder(p.hip, p.spine, p.facing, 'l'), [0.03, -0.5, fwd]),
    r: add(shoulder(p.hip, p.spine, p.facing, 'r'), [-0.03, -0.5, fwd]),
  },
  palms: [-1, 0, 0],
});

/** Squat position: hips at height `hipY`, torso leaning `lean` degrees forward. */
function squat(hipY: number, lean: number, over: Partial<Pose> = {}): Pose {
  const a = deg(lean);
  return standing({
    hip: [0, hipY, (-0.12 * (0.95 - hipY)) / 0.4],
    spine: [0, Math.cos(a), Math.sin(a)],
    facing: [0, -Math.sin(a), Math.cos(a)],
    feet: feet(0.2, BODY.ankle, 0.04),
    knees: [0.35, 0, 1],
    toes: [0.25, 0, 1],
    ...over,
  });
}

/** Hands on a bar resting on the upper back (back squat, Smith). */
const barOnBack = (p: Pose): Pose => ({
  ...p,
  hands: {
    l: add(shoulder(p.hip, p.spine, p.facing, 'l'), [0.22, 0.02, -0.08]),
    r: add(shoulder(p.hip, p.spine, p.facing, 'r'), [-0.22, 0.02, -0.08]),
  },
  palms: [0, 0, 1],
  elbows: [0.3, -1, -0.4],
});
/** Bar across the front of the shoulders, elbows high (front squat). */
const frontRack = (p: Pose): Pose => ({
  ...p,
  // Bar on the front of the shoulders, hands just outside them, elbows high and forward. The
  // elbow pole points forward and a little down: pointing it straight at the hand left the arm
  // free to unfold forward (accuracy review, 29/12/2026).
  hands: hands(p.hip, p.spine, p.facing, [0.12, 0.06, 0.04]),
  palms: [0, 0.5, -1],
  elbows: [0.15, -0.35, 1],
});
/** Holding one dumbbell upright at the chest with both hands (goblet). */
const goblet = (p: Pose): Pose => ({
  ...p,
  hands: hands(p.hip, p.spine, p.facing, [0.24, -0.2, -0.16]),
  palms: [0, 1, 0],
  elbows: [0.3, -1, 0],
});

const legCam: CameraSpec = { yaw: 70, height: 1.3, dist: 4.2, target: [0, 0.75, 0.05] };
/** Squats in a rack: slightly turned front view, so the quads show and the near plate sits off to the side. */
const rackCam: CameraSpec = { yaw: 22, height: 1.5, dist: 4.7, target: [0, 0.9, 0.05] };

export const LOWER: Record<string, Motion3D> = {
  // ---- Legs --------------------------------------------------------------------------------
  leg_press: (() => {
    const spine: V3 = [0, Math.sin(deg(35)), -Math.cos(deg(35))];
    const facing: V3 = [0, Math.cos(deg(35)), Math.sin(deg(35))];
    const hip: V3 = [0, 0.52, -0.08];
    const base: Pose = {
      hip,
      spine,
      facing,
      hands: { l: [0.3, 0.5, -0.02], r: [-0.3, 0.5, -0.02] },
      feet: feet(0.17, 0.8, 0.48), // knees about 90° at the bottom
      knees: [0.2, 1, 0.2],
      toes: [0, 0.7, 0.7],
      palms: [-1, 0, 0],
    };
    return m(
      [{ kind: 'leg_press' }],
      { yaw: 58, height: 1.6, dist: 4.4, target: [0, 0.6, 0.45] },
      base,
      { ...base, feet: feet(0.17, 0.92, 0.66) },
    );
  })(),
  goblet_squat: m(
    [{ kind: 'dumbbells', hold: 'goblet' }],
    legCam,
    goblet(standing({ feet: feet(0.2, BODY.ankle, 0.04), toes: [0.25, 0, 1] })),
    goblet(squat(0.56, 25)),
  ),
  smith_squat: m(
    [{ kind: 'smith' }],
    rackCam,
    barOnBack(
      standing({ hip: [0, 0.95, 0.05], feet: feet(0.2, BODY.ankle, 0.2), toes: [0.2, 0, 1] }),
    ),
    barOnBack(squat(0.58, 12, { hip: [0, 0.58, -0.02], feet: feet(0.2, BODY.ankle, 0.2) })),
  ),
  back_squat: m(
    [{ kind: 'rack', z: 0.3, pins: 0.88, hooks: 1.4 }, { kind: 'barbell' }],
    rackCam,
    // Bar stays over mid-foot (about z 0); thighs at least parallel at the bottom.
    barOnBack(
      standing({ hip: [0, 0.95, 0.05], feet: feet(0.2, BODY.ankle, -0.06), toes: [0.25, 0, 1] }),
    ),
    barOnBack(squat(0.47, 35, { hip: [0, 0.47, -0.2], feet: feet(0.2, BODY.ankle, -0.06) })),
  ),
  front_squat: m(
    [{ kind: 'rack', z: 0.3, pins: 0.95, hooks: 1.4 }, { kind: 'barbell' }],
    rackCam,
    frontRack(standing({ feet: feet(0.2, BODY.ankle, 0.04), toes: [0.25, 0, 1] })),
    frontRack(squat(0.56, 12)),
  ),
  ...(() => {
    const rdl = (equipment: EquipmentSpec[]): Motion3D =>
      m(
        equipment,
        CAM.side,
        hangArms(standing(), 0.06),
        hangArms(
          squat(0.84, 70, {
            hip: [0, 0.84, -0.36], // hips back so the weight stays over mid-foot
            feet: feet(0.14, BODY.ankle, 0.04),
            knees: FORWARD,
            toes: [0, 0, 1],
          }),
          0.0,
        ),
      );
    return {
      db_rdl: rdl([{ kind: 'dumbbells', hold: 'both' }]),
      bb_rdl: rdl([{ kind: 'barbell' }]),
    };
  })(),
  deadlift: (() => {
    const bottom: Pose = {
      hip: [0, 0.55, -0.3],
      spine: [0, 0.5, 0.866],
      facing: [0, -0.866, 0.5],
      hands: { l: [0.24, 0.27, 0.07], r: [-0.24, 0.27, 0.07] },
      feet: feet(0.14, BODY.ankle, 0.0),
      knees: [0.15, 0, 1],
      palms: [0, 0, -1],
    };
    const top: Pose = {
      ...hangArms(standing({ feet: feet(0.14, BODY.ankle, 0.0) }), 0.06),
      palms: [0, 0, -1],
    };
    return m([{ kind: 'barbell' }], CAM.side, bottom, top);
  })(),
  ...(() => {
    const split = (stance: number, frontZ: number): Motion3D => {
      const f = (hipY: number) =>
        hangArms(
          standing({
            hip: [0, hipY, frontZ - stance / 2],
            feet: { l: [0.14, BODY.ankle, frontZ], r: [-0.14, 0.14, frontZ - stance] },
            knees: FORWARD,
            toes: [0, -0.5, 1],
          }),
        );
      return m([{ kind: 'dumbbells', hold: 'both' }], legCam, f(0.85), f(0.58));
    };
    // Walking lunge: a real step. Feet together, the front foot lifts and lands a stride ahead,
    // the back knee drops; the rep plays back as the step home (accuracy review, 29/12/2026).
    const walking = (): Motion3D => {
      const rearZ = -0.42;
      const at = (hip: V3, l: V3, r: V3, toes: V3) =>
        hangArms(standing({ hip, feet: { l, r }, knees: FORWARD, toes }));
      return m(
        [{ kind: 'dumbbells', hold: 'both' }],
        legCam,
        at([0, 0.95, rearZ], [0.14, BODY.ankle, rearZ], [-0.14, BODY.ankle, rearZ], [0, 0, 1]),
        at([0, 0.58, 0], [0.14, BODY.ankle, 0.42], [-0.14, 0.14, rearZ], [0, -0.5, 1]),
        {
          via: {
            t: 0.45,
            pose: at([0, 0.9, -0.2], [0.14, 0.26, 0.05], [-0.14, 0.1, rearZ], [0, -0.2, 1]),
          },
        },
      );
    };
    return { split_squat: split(0.8, 0.4), walking_lunge: walking() };
  })(),
  bulgarian_split_squat: (() => {
    const f = (hipY: number, hipZ: number) =>
      hangArms(
        standing({
          hip: [0, hipY, hipZ],
          feet: { l: [0.15, BODY.ankle, 0.28], r: [-0.08, 0.53, -0.38] },
          knees: FORWARD,
          toes: [0, -0.6, 1],
        }),
      );
    return m(
      [
        { kind: 'bench', angle: 0, z: -0.6 },
        { kind: 'dumbbells', hold: 'both' },
      ],
      legCam,
      f(0.9, 0.04),
      f(0.58, -0.04),
    );
  })(),
  leg_extension: (() => {
    const p = seated({
      hands: { l: [0.27, 0.55, 0.06], r: [-0.27, 0.55, 0.06] },
      palms: [-1, 0, 0],
      knees: [0, 1, 0.3],
      toes: [0, 0.6, 1],
    });
    return m(
      [{ kind: 'leg_extension' }],
      legCam,
      { ...p, feet: feet(0.15, 0.12, 0.36) },
      { ...p, feet: feet(0.15, 0.48, 0.8) },
    );
  })(),
  leg_curl: (() => {
    const p = seated({
      hands: { l: [0.27, 0.55, 0.06], r: [-0.27, 0.55, 0.06] },
      palms: [-1, 0, 0],
      knees: [0, 1, 0.3],
      toes: [0, 0.6, 1],
    });
    return m(
      [{ kind: 'leg_curl' }],
      legCam,
      { ...p, feet: feet(0.15, 0.46, 0.8) },
      { ...p, feet: feet(0.15, 0.14, 0.22) },
    );
  })(),
  calf_raise: (() => {
    const f = (ankleY: number, toes: V3, hipY: number) => {
      const p = standing({ hip: [0, hipY, 0], feet: feet(0.12, ankleY, -0.02), toes });
      return {
        ...p,
        hands: {
          l: add(shoulder(p.hip, p.spine, p.facing, 'l'), [0.12, -0.04, 0.06]),
          r: add(shoulder(p.hip, p.spine, p.facing, 'r'), [-0.12, -0.04, 0.06]),
        },
        palms: [-1, 0, 0] as V3,
        elbows: [0.3, -1, 0] as V3,
      };
    };
    return m(
      [{ kind: 'calf_raise' }],
      legCam,
      f(0.13, [0, 0.15, 1], 0.99),
      f(0.24, [0, -0.7, 0.7], 1.1),
    );
  })(),

  // ---- Core --------------------------------------------------------------------------------
  dead_bug: (() => {
    const base = floorBack({ feet: feet(0.13, 0.55, 0.7), knees: [0, 1, 0.3], toes: [0, 0.3, 1] });
    const up = hands(base.hip, base.spine, base.facing, [0.5, 0.0, 0.0]);
    const over = hands(base.hip, base.spine, base.facing, [0.08, 0.5, 0.06]);
    return m(
      [{ kind: 'mat' }],
      CAM.sideLow,
      { ...base, hands: up, palms: [0, 0, 1] },
      {
        ...base,
        hands: { l: over.l, r: up.r },
        feet: { l: base.feet.l, r: [-0.13, 0.18, 1.08] },
        palms: [0, 0, 1],
      },
    );
  })(),
  plank: m(
    [{ kind: 'mat' }],
    CAM.sideLow,
    prone('toes', 0.32, -0.8, true),
    prone('toes', 0.32, -0.8, true),
    {
      hold: true,
      grip: 'open',
    },
  ),
  long_lever_plank: m(
    [{ kind: 'mat' }],
    CAM.sideLow,
    prone('toes', 0.3, -0.98, true),
    prone('toes', 0.3, -0.98, true),
    {
      hold: true,
      grip: 'open',
    },
  ),
  side_plank: (() => {
    const s = 0.24;
    const c = Math.sqrt(1 - s * s);
    const spine: V3 = [0, s, -c];
    const facing: V3 = [1, 0, 0];
    const hip: V3 = [0, 0.1 + BODY.leg * s, 0.8 - BODY.leg * c];
    const p: Pose = {
      hip,
      spine,
      facing,
      hands: { l: [0.26, 0.05, -0.6], r: [0.06, 0.5, -0.04] },
      feet: { l: [0.0, 0.07, 0.8], r: [0.0, 0.17, 0.82] },
      knees: [1, 0, 0],
      toes: [0, 0, 1],
      elbows: [0, -1, 0.2],
      palms: [0, -1, 0],
    };
    return m([{ kind: 'mat' }], { yaw: 90, height: 1.0, dist: 3.6, target: [0, 0.32, 0.1] }, p, p, {
      hold: true,
      grip: 'open',
    });
  })(),
  crunch: (() => {
    const base = floorBack({ feet: feet(0.14, 0.09, 0.62) });
    const chest = (p: Pose): Pose => ({
      ...p,
      hands: hands(p.hip, p.spine, p.facing, [0.12, -0.12, -0.15]),
      palms: [0, 0, 1],
    });
    return m(
      [{ kind: 'mat' }],
      CAM.sideLow,
      chest(base),
      // Shoulder blades just off the floor; lower back stays down (a crunch, not a sit-up).
      chest({ ...base, spine: [0, 0.26, -0.97], facing: [0, 0.97, 0.26] }),
      { grip: 'open' },
    );
  })(),
  reverse_crunch: (() => {
    const handsDown = { l: [0.3, 0.05, 0.2] as V3, r: [-0.3, 0.05, 0.2] as V3 };
    const base = floorBack({
      hands: handsDown,
      feet: feet(0.12, 0.55, 0.7),
      knees: [0, 1, 0.3],
      palms: [0, -1, 0],
    });
    return m(
      [{ kind: 'mat' }],
      CAM.sideLow,
      base,
      {
        ...base,
        hip: [0, 0.17, 0.2],
        spine: [0, -0.25, -0.97],
        facing: [0, 0.97, -0.25],
        feet: feet(0.12, 0.72, 0.34),
      },
      { grip: 'open' },
    );
  })(),
  cable_crunch: (() => {
    const kneel = (hip: V3, spine: V3, facing: V3): Pose => ({
      hip,
      spine,
      facing,
      hands: hands(hip, spine, facing, [0.12, 0.08, -0.12]),
      feet: feet(0.14, 0.1, -0.22),
      knees: [0, -0.6, 1],
      toes: [0, -0.3, -1],
      palms: [-1, 0, 0],
      elbows: [0.3, -0.5, 0.6],
    });
    return m(
      [{ kind: 'cable', pulley: [0, 2.05, 0.8], attach: 'rope', hand: 'both' }, { kind: 'mat' }],
      CAM.side,
      kneel([0, 0.52, 0.22], [0, 0.97, 0.24], [0, -0.24, 0.97]),
      // About 60° from upright: curl down until the elbows near the thighs; the hips stay
      // roughly over the knees (accuracy review, 29/12/2026: 35° looked like a lean).
      kneel([0, 0.5, 0.17], [0, 0.5, 0.866], [0, -0.866, 0.5]),
    );
  })(),
  captains_chair_knee_raise: (() => {
    const hip: V3 = [0, 1.06, -0.1];
    const base: Pose = {
      hip,
      spine: UP,
      facing: FORWARD,
      hands: { l: [0.28, 1.28, 0.22], r: [-0.28, 1.28, 0.22] },
      feet: feet(0.1, 0.22, -0.04),
      knees: FORWARD,
      toes: [0, -1, 0.3],
      elbows: [0, -1, -0.3],
      palms: [-1, 0, 0],
    };
    // Knees up and the hips curl: pelvis tips forward, upper back stays on the pad.
    return m([{ kind: 'captains_chair' }], CAM.side, base, {
      ...base,
      hip: add(hip, [0, 0.06, 0.08]),
      spine: [0, 0.94, -0.34],
      facing: [0, 0.34, 0.94],
      feet: feet(0.1, 0.72, 0.42),
    });
  })(),
  ...(() => {
    const raise = (finish: (p: Pose) => Pose): Motion3D => {
      const p = hanging(LAYOUT.pullupBarY, 0.6);
      return m([{ kind: 'pullup_bar' }], CAM.hang, p, finish(p));
    };
    return {
      hanging_knee_raise: raise((p) => ({
        ...p,
        // Hips curl up, not just the knees.
        hip: add(p.hip, [0, 0.06, 0.08]),
        spine: [0, 0.94, -0.34],
        facing: [0, 0.34, 0.94],
        feet: feet(0.1, p.hip[1] - 0.05, 0.5),
      })),
      hanging_leg_raise: raise((p) => ({
        ...p,
        feet: feet(0.1, p.hip[1] - 0.06, 0.84),
        knees: [0, 1, 0],
      })),
      toes_to_bar: raise((p) => ({
        ...p,
        hip: add(p.hip, [0, 0.1, 0.1]),
        spine: [0, 0.8, -0.6],
        facing: [0, 0.6, 0.8],
        feet: feet(0.1, LAYOUT.pullupBarY - 0.06, 0.08), // toes touch the bar
        knees: [0, 1, 0],
      })),
    };
  })(),
  ab_wheel_knees: m(
    [{ kind: 'ab_wheel' }],
    CAM.sideLow,
    {
      hip: [0, 0.47, 0.25],
      spine: [0, 0.2, -0.98],
      facing: [0, -0.98, -0.2],
      hands: { l: [-0.1, 0.11, -0.25], r: [0.1, 0.11, -0.25] },
      feet: feet(-0.14, 0.12, 0.78),
      knees: [0, -1, 0],
      toes: [0, -0.3, 1],
      palms: [0, 0, -1],
    },
    {
      hip: [0, 0.33, -0.04],
      spine: [0, 0.12, -0.99],
      facing: [0, -0.99, -0.12],
      hands: { l: [-0.1, 0.11, -0.92], r: [0.1, 0.11, -0.92] },
      feet: feet(-0.14, 0.12, 0.78),
      knees: [0, -1, 0],
      toes: [0, -0.3, 1],
      palms: [0, 0, -1],
    },
  ),
  ab_wheel_full: m(
    [{ kind: 'ab_wheel' }],
    CAM.sideLow,
    {
      hip: [0, 0.75, 0.35],
      spine: [0, -0.55, -0.83],
      facing: [0, -0.83, 0.55],
      hands: { l: [-0.1, 0.11, -0.1], r: [0.1, 0.11, -0.1] },
      feet: feet(-0.12, 0.12, 0.85),
      knees: [0, -1, 0],
      toes: [0, -1, 0.3],
      palms: [0, 0, -1],
    },
    {
      hip: [0, 0.3, 0.0],
      spine: [0, 0.1, -0.995],
      facing: [0, -0.995, -0.1],
      hands: { l: [-0.1, 0.11, -0.92], r: [0.1, 0.11, -0.92] },
      feet: feet(-0.12, 0.12, 0.85),
      knees: [0, -1, 0],
      toes: [0, -1, 0.3],
      palms: [0, 0, -1],
    },
  ),
  pallof_press: (() => {
    const p = standing({ feet: feet(0.2, BODY.ankle, 0.02) });
    return m(
      [{ kind: 'cable', pulley: [0.95, 1.15, 0.12], attach: 'handle', hand: 'both' }],
      CAM.front,
      {
        ...p,
        hands: { l: [0.04, 1.2, 0.2], r: [-0.04, 1.2, 0.2] },
        palms: [-1, 0, 0],
        elbows: [0.3, -1, 0],
      },
      {
        ...p,
        hands: { l: [0.03, 1.22, 0.48], r: [-0.03, 1.22, 0.48] },
        palms: [-1, 0, 0],
        elbows: [0.3, -1, 0],
      },
    );
  })(),
};

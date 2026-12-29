import { LAYOUT } from '../equipment/gym';
import type { CameraSpec } from '../scene';
import type { EquipmentSpec, Motion3D, Pose, V3 } from '../types';
import {
  BODY,
  CAM,
  FORWARD,
  add,
  deg,
  feet,
  hands,
  hanging,
  incline,
  prone,
  seated,
  shoulder,
  standing,
  supine,
  withPose,
} from './body';

const m = (
  equipment: EquipmentSpec[],
  camera: CameraSpec,
  start: Pose,
  finish: Pose,
  more: Partial<Motion3D> = {},
): Motion3D => ({ equipment, camera, start, finish, ...more });

/** Same pose, hands moved relative to the shoulders. */
const armsAt = (p: Pose, v: V3, vr?: V3): Pose => ({
  ...p,
  hands: hands(p.hip, p.spine, p.facing, v, vr),
});
/** Arms hanging straight down (in the world) from the shoulders. */
const hangArms = (p: Pose, fwd = 0.04): Pose => ({
  ...p,
  hands: {
    l: add(shoulder(p.hip, p.spine, p.facing, 'l'), [0.02, -0.51, fwd]),
    r: add(shoulder(p.hip, p.spine, p.facing, 'r'), [-0.02, -0.51, fwd]),
  },
});

const PALMS_FWD: V3 = [0, 0, 1];
const PALMS_IN: V3 = [-1, 0, 0];
const PALMS_DOWN: V3 = [0, -1, 0];
const PALMS_UP_CURL: V3 = [0, 1, -0.2];
const ELBOWS_OUT: V3 = [1, -0.5, -0.2];
/** Overhead press: elbows slightly in front of the body, easier on the shoulders. */
const ELBOWS_PRESS: V3 = [1, -0.5, 0.3];
const ELBOWS_BACK: V3 = [0.15, -0.4, -1];

const benchCam: CameraSpec = { yaw: 40, height: 1.55, dist: 3.4, target: [0, 0.6, -0.1] };
const seatCam: CameraSpec = { yaw: 25, height: 1.45, dist: 3.8, target: [0, 0.9, 0] };
const seatBehind: CameraSpec = { yaw: 160, height: 1.55, dist: 3.8, target: [0, 1.0, 0] };

// ---- Chest -----------------------------------------------------------------------------------

const supineBench = supine();
/** Elbows about 45° from the body (bench press); tucked closer for the close-grip press. */
const ELBOWS_45: V3 = [0.6, -0.6, 0.8];
const ELBOWS_TUCKED: V3 = [0.25, -0.6, 1];
/** Bar touches the lower chest at the bottom, same grip all the way up. */
const benchPress = (width: number, elbows: V3 = ELBOWS_45): Motion3D =>
  m(
    [
      { kind: 'bench', angle: 0 },
      { kind: 'rack', z: 0.05, pins: 0.62, hooks: 1.08 },
      { kind: 'barbell' },
    ],
    benchCam,
    withPose(armsAt(supineBench, [0.13, -0.1, width]), { palms: PALMS_FWD, elbows }),
    withPose(armsAt(supineBench, [0.5, 0.0, width]), { palms: PALMS_FWD, elbows }),
  );

const inclineBench = incline(35);
const deck = seated();

export const UPPER: Record<string, Motion3D> = {
  pushup: m([{ kind: 'mat' }], CAM.sideLow, prone('toes', 0.6, -0.5), prone('toes', 0.17, -0.5)),
  knee_pushup: m(
    [{ kind: 'mat' }],
    CAM.sideLow,
    prone('knees', 0.58, -0.42),
    prone('knees', 0.17, -0.42),
  ),
  machine_chest_press: m(
    [{ kind: 'press_machine', angle: 8 }],
    seatCam,
    withPose(armsAt(deck, [0.08, -0.1, 0.12]), { palms: PALMS_FWD, elbows: ELBOWS_OUT }),
    withPose(armsAt(deck, [0.5, -0.1, 0.0]), { palms: PALMS_FWD, elbows: ELBOWS_OUT }),
  ),
  db_bench_press: m(
    [
      { kind: 'bench', angle: 0 },
      { kind: 'dumbbells', hold: 'both' },
    ],
    benchCam,
    withPose(armsAt(supineBench, [0.12, -0.08, 0.14]), { palms: PALMS_FWD, elbows: ELBOWS_45 }),
    withPose(armsAt(supineBench, [0.52, 0.02, 0.0]), { palms: PALMS_FWD, elbows: ELBOWS_45 }),
  ),
  bb_bench_press: benchPress(0.08),
  paused_bench_press: benchPress(0.08),
  close_grip_bench: benchPress(0.0, ELBOWS_TUCKED),
  incline_machine_press: m(
    [{ kind: 'press_machine', angle: 30 }],
    seatCam,
    (() => {
      const p = seated({
        spine: [0, Math.cos(deg(30)), -Math.sin(deg(30))],
        facing: [0, Math.sin(deg(30)), Math.cos(deg(30))],
        hip: [0, 0.585, 0.02],
      });
      return withPose(armsAt(p, [0.08, -0.06, 0.12]), { palms: PALMS_FWD, elbows: ELBOWS_OUT });
    })(),
    (() => {
      const p = seated({
        spine: [0, Math.cos(deg(30)), -Math.sin(deg(30))],
        facing: [0, Math.sin(deg(30)), Math.cos(deg(30))],
        hip: [0, 0.585, 0.02],
      });
      return withPose(armsAt(p, [0.5, 0.04, 0.0]), { palms: PALMS_FWD, elbows: ELBOWS_OUT });
    })(),
  ),
  incline_db_press: m(
    [
      { kind: 'bench', angle: 35 },
      { kind: 'dumbbells', hold: 'both' },
    ],
    benchCam,
    withPose(armsAt(inclineBench, [0.14, 0.0, 0.15]), { palms: PALMS_FWD, elbows: [1, -0.6, 0.2] }),
    withPose(armsAt(inclineBench, [0.52, 0.0, 0.02]), { palms: PALMS_FWD, elbows: [1, -0.6, 0.2] }),
  ),
  incline_bb_press: m(
    [
      { kind: 'bench', angle: 35 },
      { kind: 'rack', z: -0.05, pins: 0.86, hooks: 1.35 },
      { kind: 'barbell' },
    ],
    benchCam,
    withPose(armsAt(inclineBench, [0.13, -0.08, 0.08]), { palms: PALMS_FWD, elbows: ELBOWS_45 }),
    withPose(armsAt(inclineBench, [0.5, 0.02, 0.08]), { palms: PALMS_FWD, elbows: ELBOWS_45 }),
  ),
  pec_deck: m(
    [{ kind: 'pec_deck' }],
    { yaw: 22, height: 1.5, dist: 3.9, target: [0, 1.0, 0.05] },
    withPose(armsAt(deck, [0.06, -0.02, 0.48]), { palms: PALMS_FWD, elbows: [0, -1, -0.2] }),
    withPose(armsAt(deck, [0.44, -0.03, -0.12]), { palms: PALMS_IN, elbows: [0.3, -1, 0] }),
  ),
  cable_fly: (() => {
    const p = standing({
      spine: [0, 1, 0.12],
      feet: feet(0.14, BODY.ankle, 0.18, 0.14, BODY.ankle, -0.18),
    });
    return m(
      [
        { kind: 'cable', pulley: [0.95, 1.5, -0.05], attach: 'handle', hand: 'l' },
        { kind: 'cable', pulley: [-0.95, 1.5, -0.05], attach: 'handle', hand: 'r' },
      ],
      CAM.front,
      withPose(armsAt(p, [0.06, 0.08, 0.48]), { palms: PALMS_FWD, elbows: [0, -1, -0.3] }),
      withPose(armsAt(p, [0.42, -0.08, -0.12]), { palms: PALMS_IN, elbows: [0.4, -1, 0] }),
    );
  })(),
  db_fly: m(
    [
      { kind: 'bench', angle: 0 },
      { kind: 'dumbbells', hold: 'both' },
    ],
    benchCam,
    withPose(armsAt(supineBench, [0.16, 0.0, 0.47]), { palms: [0, 1, 0], elbows: [0, -1, 0.2] }),
    withPose(armsAt(supineBench, [0.51, 0.0, 0.0]), { palms: PALMS_IN, elbows: [1, -0.4, 0] }),
  ),
  ...(() => {
    const bars = (assisted: boolean): Motion3D => {
      const hands0 = {
        l: [LAYOUT.dipBarX, LAYOUT.dipBarY + 0.03, 0.04] as V3,
        r: [-LAYOUT.dipBarX, LAYOUT.dipBarY + 0.03, 0.04] as V3,
      };
      /** Shoulders at height `shoulderY`, `shoulderZ` in front of the bars, torso leaning `lean`°. */
      const pose = (shoulderY: number, lean: number, shoulderZ: number): Pose => {
        const a = deg(lean);
        const spine: V3 = [0, Math.cos(a), Math.sin(a)];
        const hip: V3 = [
          0,
          shoulderY - BODY.shoulderUp * Math.cos(a),
          shoulderZ - BODY.shoulderUp * Math.sin(a),
        ];
        return {
          hip,
          spine,
          facing: [0, -Math.sin(a), Math.cos(a)],
          hands: hands0,
          feet: feet(0.12, hip[1] - 0.44, hip[2] - 0.38),
          knees: FORWARD,
          elbows: [0.2, 0, -1],
          palms: PALMS_IN,
          toes: [0, -1, -0.2],
        };
      };
      return m(
        [{ kind: 'dip_bars', assisted }],
        { yaw: 55, height: 1.5, dist: 4.0, target: [0, 1.05, 0] },
        // Arms straight at the top; at the bottom upper arms about level with the floor (90° elbows).
        pose(LAYOUT.dipBarY + 0.55, 6, 0.04),
        pose(LAYOUT.dipBarY + 0.28, 22, 0.25),
      );
    };
    return { assisted_dip: bars(true), dip: bars(false), weighted_dip: bars(false) };
  })(),

  // ---- Back --------------------------------------------------------------------------------
  lat_pulldown: (() => {
    const p = seated({ spine: [0, 1, -0.16] });
    return m(
      [{ kind: 'lat_pulldown' }],
      seatBehind,
      withPose(armsAt(p, [0.06, 0.47, 0.22]), { palms: PALMS_FWD, elbows: [0.6, -0.4, -0.4] }),
      withPose(armsAt(p, [0.16, 0.03, 0.22]), { palms: PALMS_FWD, elbows: [0.3, -1, -0.5] }),
    );
  })(),
  ...(() => {
    const pull = (assisted: boolean): Motion3D => {
      const bottom = hanging(LAYOUT.pullupBarY, 0.62);
      const kneel = assisted
        ? { feet: feet(0.1, bottom.hip[1] - 0.44, -0.4), knees: FORWARD as V3 }
        : { feet: feet(0.1, bottom.hip[1] - 0.6, -0.25), knees: FORWARD as V3 };
      const top: Pose = { ...bottom, hip: add(bottom.hip, [0, 0.42, -0.02]) };
      return m(
        [{ kind: 'pullup_bar', assisted }],
        { yaw: 160, height: 1.7, dist: 4.3, target: [0, 1.4, 0] },
        { ...bottom, ...kneel, elbows: [0.8, -0.4, -0.3] },
        {
          ...top,
          feet: { l: add(kneel.feet.l, [0, 0.42, 0]), r: add(kneel.feet.r, [0, 0.42, 0]) },
          knees: kneel.knees,
          elbows: [0.6, -0.8, -0.3],
        },
      );
    };
    return { assisted_pullup: pull(true), pullup: pull(false), weighted_pullup: pull(false) };
  })(),
  seated_cable_row: (() => {
    const p = seated({ hip: [0, 0.52, -0.08], spine: [0, 1, 0.05], feet: feet(0.15, 0.3, 0.72) });
    return m(
      [{ kind: 'seated_row' }],
      CAM.side,
      withPose(armsAt(p, [0.44, -0.2, -0.17]), {
        palms: PALMS_IN,
        elbows: ELBOWS_BACK,
        knees: [0, 1, 0.3],
      }),
      withPose(armsAt(p, [0.08, -0.32, -0.12]), {
        palms: PALMS_IN,
        elbows: ELBOWS_BACK,
        knees: [0, 1, 0.3],
      }),
    );
  })(),
  chest_supported_row: (() => {
    const p = seated({
      hip: [0, 0.585, -0.05],
      spine: [0, 0.94, 0.34],
      facing: [0, -0.34, 0.94],
      feet: feet(0.16, BODY.ankle, 0.42),
    });
    return m(
      [{ kind: 'chest_row' }],
      { yaw: 140, height: 1.6, dist: 3.9, target: [0, 1.0, 0.2] },
      withPose(armsAt(p, [0.44, -0.18, 0.05]), { palms: PALMS_IN, elbows: ELBOWS_BACK }),
      withPose(armsAt(p, [-0.02, -0.16, 0.1]), { palms: PALMS_IN, elbows: ELBOWS_BACK }),
    );
  })(),
  one_arm_db_row: (() => {
    const hip: V3 = [-0.02, 0.9, 0.02];
    const spine: V3 = [0, 0.06, -1];
    const facing: V3 = [0, -1, 0.06];
    const base: Pose = {
      hip,
      spine,
      facing,
      // Bent over with the head toward −z, his left side is at −x.
      hands: { l: [-0.12, 0.5, -0.44], r: [0.24, 0.4, -0.3] },
      feet: { l: [-0.08, 0.53, 0.44], r: [0.26, BODY.ankle, 0.0] },
      knees: [0, -1, 0],
      toes: [0, -0.4, 1],
      palms: PALMS_IN,
      elbows: [0.2, 0.3, 1],
    };
    return m(
      [
        { kind: 'bench', angle: 0 },
        { kind: 'dumbbells', hold: 'r' },
      ],
      { yaw: 70, height: 1.4, dist: 3.8, target: [0, 0.7, -0.1] },
      base,
      { ...base, hands: { l: base.hands.l, r: [0.22, 0.72, -0.1] } },
    );
  })(),
  bb_row: (() => {
    const p = hangArms(
      standing({
        hip: [0, 0.86, -0.18],
        spine: [0, 0.71, 0.71],
        facing: [0, -0.71, 0.71],
        knees: FORWARD,
      }),
    );
    const top = withPose(p, {
      hands: {
        l: add(shoulder(p.hip, p.spine, p.facing, 'l'), [0.04, -0.3, -0.18]),
        r: add(shoulder(p.hip, p.spine, p.facing, 'r'), [-0.04, -0.3, -0.18]),
      },
    });
    return m(
      [{ kind: 'barbell' }],
      { yaw: 55, height: 1.4, dist: 4.0, target: [0, 0.8, 0] },
      { ...p, palms: [0, 0, -1] },
      { ...top, palms: [0, 0, -1], elbows: [0.3, 0.2, -1] },
    );
  })(),
  face_pull: (() => {
    const p = standing({ feet: feet(0.14, BODY.ankle, 0.12, 0.14, BODY.ankle, -0.12) });
    return m(
      [{ kind: 'cable', pulley: [0, 1.62, 0.95], attach: 'rope', hand: 'both' }],
      { yaw: 145, height: 1.6, dist: 3.9, target: [0, 1.3, 0.2] },
      withPose(armsAt(p, [0.5, 0.06, -0.12]), { palms: PALMS_DOWN, elbows: [0.6, 0.3, -0.4] }),
      withPose(armsAt(p, [-0.02, 0.16, 0.2]), { palms: [-0.5, 0, 1], elbows: [0.6, 0.5, -0.6] }),
    );
  })(),
  reverse_pec_deck: (() => {
    const p = seated({ hip: [0, 0.585, 0.02], spine: [0, 1, 0.12] });
    return m(
      [{ kind: 'pec_deck', reverse: true }],
      { yaw: 160, height: 1.6, dist: 3.9, target: [0, 1.05, 0.1] },
      withPose(armsAt(p, [0.46, -0.03, -0.08]), { palms: PALMS_IN, elbows: [0.3, -1, 0] }),
      withPose(armsAt(p, [-0.04, -0.03, 0.5]), { palms: [0, 0, -1], elbows: [0, -1, -0.2] }),
    );
  })(),

  // ---- Shoulders ---------------------------------------------------------------------------
  machine_shoulder_press: m(
    [{ kind: 'press_machine', angle: 5 }],
    seatCam,
    withPose(armsAt(deck, [0.06, 0.1, 0.14]), { palms: PALMS_FWD, elbows: ELBOWS_PRESS }),
    withPose(armsAt(deck, [0.06, 0.51, 0.06]), { palms: PALMS_FWD, elbows: ELBOWS_PRESS }),
  ),
  seated_db_ohp: (() => {
    const p = seated({
      hip: [0, 0.545, 0.16],
      spine: [0, 1, -0.1],
      feet: feet(0.2, BODY.ankle, 0.6),
    });
    return m(
      [
        { kind: 'bench', angle: 80, z: 0.05 },
        { kind: 'dumbbells', hold: 'both' },
      ],
      CAM.front,
      withPose(armsAt(p, [0.06, 0.1, 0.16]), { palms: PALMS_FWD, elbows: ELBOWS_PRESS }),
      withPose(armsAt(p, [0.06, 0.51, 0.06]), { palms: PALMS_FWD, elbows: ELBOWS_PRESS }),
    );
  })(),
  bb_ohp: m(
    [{ kind: 'barbell' }],
    CAM.front,
    withPose(armsAt(standing(), [0.15, 0.02, 0.06]), {
      palms: PALMS_FWD,
      elbows: [0.3, -0.6, 0.6],
    }),
    withPose(armsAt(standing(), [0.06, 0.51, 0.04]), {
      palms: PALMS_FWD,
      elbows: [0.3, -0.6, 0.6],
    }),
  ),
  db_lateral_raise: m(
    [{ kind: 'dumbbells', hold: 'both' }],
    CAM.front,
    withPose(armsAt(standing({ spine: [0, 1, 0.08] }), [0.06, -0.5, 0.08]), { palms: PALMS_IN }),
    withPose(armsAt(standing({ spine: [0, 1, 0.08] }), [0.08, -0.02, 0.51]), {
      palms: PALMS_DOWN,
      elbows: [0, -1, -0.3],
    }),
  ),
  cable_lateral_raise: m(
    [{ kind: 'cable', pulley: [-0.32, 0.2, 0.05], attach: 'handle', hand: 'l' }],
    CAM.front,
    withPose(armsAt(standing(), [0.1, -0.48, -0.2], [0.04, -0.5, 0.06]), { palms: PALMS_IN }),
    withPose(armsAt(standing(), [0.08, -0.02, 0.51], [0.04, -0.5, 0.06]), {
      palms: PALMS_DOWN,
      elbows: [0, -1, -0.3],
    }),
  ),
  leanaway_lateral_raise: (() => {
    const lean: V3 = [0.25, 0.97, 0];
    const p = standing({
      spine: lean,
      hip: [0.12, 0.94, 0],
      feet: feet(0.0, BODY.ankle, 0.02, 0.2, BODY.ankle, 0.02),
    });
    const towerHand: V3 = [-0.32, 1.28, 0.06];
    return m(
      [{ kind: 'cable', pulley: [-0.45, 0.2, 0.05], attach: 'handle', hand: 'l' }],
      CAM.front,
      {
        ...armsAt(p, [0.1, -0.48, -0.2]),
        hands: { l: hands(p.hip, lean, FORWARD, [0.1, -0.46, -0.18]).l, r: towerHand },
        palms: PALMS_IN,
      },
      {
        ...armsAt(p, [0.08, -0.02, 0.51]),
        hands: { l: hands(p.hip, lean, FORWARD, [0.08, -0.02, 0.48]).l, r: towerHand },
        palms: PALMS_DOWN,
        elbows: [0, -1, -0.3],
      },
    );
  })(),

  // ---- Arms --------------------------------------------------------------------------------
  ...(() => {
    const curl = (equipment: EquipmentSpec[], palms: V3, width = 0.04): Motion3D =>
      m(
        equipment,
        CAM.front,
        withPose(armsAt(standing(), [0.1, -0.5, width]), {
          palms: palms === PALMS_IN ? PALMS_IN : PALMS_FWD,
          elbows: ELBOWS_BACK,
        }),
        withPose(armsAt(standing(), [0.2, -0.04, width]), {
          palms: palms === PALMS_IN ? PALMS_IN : PALMS_UP_CURL,
          elbows: ELBOWS_BACK,
        }),
      );
    return {
      cable_curl: curl(
        [{ kind: 'cable', pulley: [0, 0.2, 0.6], attach: 'bar', hand: 'both' }],
        PALMS_FWD,
      ),
      db_curl: curl([{ kind: 'dumbbells', hold: 'both' }], PALMS_FWD),
      ez_curl: curl([{ kind: 'barbell', ez: true }], PALMS_FWD, 0.0),
      bb_curl: curl([{ kind: 'barbell' }], PALMS_FWD, 0.06),
      hammer_curl: curl([{ kind: 'dumbbells', hold: 'both', axis: 'forward' }], PALMS_IN),
    };
  })(),
  incline_db_curl: (() => {
    const p = incline(45);
    const sh = (s: 'l' | 'r') => shoulder(p.hip, p.spine, p.facing, s);
    return m(
      [
        { kind: 'bench', angle: 45 },
        { kind: 'dumbbells', hold: 'both' },
      ],
      CAM.side,
      {
        ...p,
        // Arms fully straight at the bottom (0.528 m), so the elbow the arc turns around is the
        // elbow the solver finds (accuracy review, 29/12/2026).
        hands: {
          l: add(sh('l'), [0.0418, -0.5228, 0.0627]),
          r: add(sh('r'), [-0.0418, -0.5228, 0.0627]),
        },
        palms: PALMS_FWD,
        elbows: [0, 0, -1],
      },
      {
        ...p,
        // One forearm from the elbow, which stays hanging under the shoulder (accuracy review,
        // 29/12/2026: a shorter reach pulled the elbow forward).
        hands: { l: add(sh('l'), [0.04, -0.08, 0.23]), r: add(sh('r'), [-0.04, -0.08, 0.23]) },
        palms: PALMS_UP_CURL,
        elbows: [0, 0, -1],
      },
    );
  })(),
  bayesian_cable_curl: (() => {
    const p = standing({ feet: feet(0.14, BODY.ankle, 0.2, 0.14, BODY.ankle, -0.15) });
    const sh = shoulder(p.hip, p.spine, p.facing, 'l');
    return m(
      [{ kind: 'cable', pulley: [0.3, 0.35, -0.9], attach: 'handle', hand: 'l' }],
      CAM.side,
      {
        ...p,
        hands: {
          l: add(sh, [0.0413, -0.3926, -0.3513]), // fully straight, back and down
          r: hands(p.hip, p.spine, p.facing, [0.04, -0.5, 0.06]).r,
        },
        palms: PALMS_FWD,
        elbows: [0, -0.3, -1],
      },
      {
        ...p,
        hands: {
          l: add(sh, [0.04, -0.12, 0.08]),
          r: hands(p.hip, p.spine, p.facing, [0.04, -0.5, 0.06]).r,
        },
        palms: PALMS_UP_CURL,
        elbows: [0, -0.3, -1],
      },
    );
  })(),
  rope_pushdown: (() => {
    const p = standing({ spine: [0, 1, 0.1] });
    return m(
      [{ kind: 'cable', pulley: [0, 2.0, 0.42], attach: 'rope', hand: 'both' }],
      { yaw: 62, height: 1.5, dist: 4.0, target: [0, 1.05, 0.1] },
      // Elbows pinned at the sides, forearms just above level: the hands one forearm in front
      // of a still elbow (accuracy review, 29/12/2026).
      withPose(armsAt(p, [0.288, -0.169, -0.06]), { palms: PALMS_IN, elbows: ELBOWS_BACK }),
      withPose(armsAt(p, [0.1029, -0.5146, 0.0618]), { palms: PALMS_IN, elbows: ELBOWS_BACK }), // locked out
    );
  })(),
  overhead_cable_ext: (() => {
    const p = standing({
      spine: [0, 1, 0.18],
      feet: feet(0.14, BODY.ankle, 0.25, 0.14, BODY.ankle, -0.2),
    });
    return m(
      [{ kind: 'cable', pulley: [0, 1.55, -0.7], attach: 'rope', hand: 'both' }],
      CAM.side,
      withPose(armsAt(p, [-0.12, 0.26, -0.08]), { palms: PALMS_IN, elbows: [0, 1, 0.3] }),
      withPose(armsAt(p, [0.29, 0.41, -0.08]), { palms: PALMS_IN, elbows: [0, 1, 0.3] }),
    );
  })(),
  skull_crusher: m(
    [
      { kind: 'bench', angle: 0 },
      { kind: 'barbell', ez: true },
    ],
    benchCam,
    withPose(armsAt(supineBench, [0.5207, 0.0833, 0.0208]), {
      palms: PALMS_FWD,
      elbows: [0, 1, -0.2],
    }), // locked out
    // Bar lowered to just behind the forehead, upper arms still: one forearm from the elbow.
    withPose(armsAt(supineBench, [0.178, 0.297, 0.02]), { palms: PALMS_FWD, elbows: [0, 1, -0.2] }),
  ),
};

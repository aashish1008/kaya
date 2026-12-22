import type { CameraSpec } from '../scene';
import type { Pose, Side, V3 } from '../types';

/**
 * The man's proportions (from the rig, metres) and helpers to place hands and feet relative to
 * his own body: f = forward (the way his chest faces), u = up along his spine, o = outward
 * (to his left for the left hand, to his right for the right one).
 */
export const BODY = {
  pelvisY: 0.963,
  shoulderUp: 0.47,
  shoulderOut: 0.2,
  hipOut: 0.11,
  arm: 0.53, // shoulder → wrist, straight
  upperArm: 0.262,
  thigh: 0.44,
  shin: 0.45,
  leg: 0.88, // hip joint → ankle, straight
  ankle: 0.08, // ankle height standing in trainers
} as const;

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const norm = (a: V3): V3 => scale(a, 1 / Math.hypot(...a));
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const deg = (d: number) => (d * Math.PI) / 180;

/** His own axes for a spine direction and chest facing. */
export function axes(spine: V3, facing: V3) {
  const up = norm(spine);
  const left = norm(cross(up, facing));
  const fwd = norm(cross(left, up));
  return { up, fwd, left };
}

/** Point relative to the body: f forward, u up the spine, o outward for `side`. */
export function rel(origin: V3, spine: V3, facing: V3, side: Side, [f, u, o]: V3): V3 {
  const a = axes(spine, facing);
  const s = side === 'l' ? 1 : -1;
  return add(origin, add(add(scale(a.fwd, f), scale(a.up, u)), scale(a.left, o * s)));
}

/** Approximate shoulder joint for a hip position, spine and facing. */
export function shoulder(hip: V3, spine: V3, facing: V3, side: Side): V3 {
  return rel(hip, spine, facing, side, [0.02, BODY.shoulderUp, BODY.shoulderOut]);
}

/** Hand target relative to the shoulder (f, u, o) for both sides. */
export function hands(hip: V3, spine: V3, facing: V3, v: V3, vr: V3 = v): Pose['hands'] {
  return {
    l: rel(shoulder(hip, spine, facing, 'l'), spine, facing, 'l', v),
    r: rel(shoulder(hip, spine, facing, 'r'), spine, facing, 'r', vr),
  };
}

/** Feet at (x out from the middle, y, z) for both sides. */
export function feet(x: number, y: number, z: number, xr = x, yr = y, zr = z): Pose['feet'] {
  return { l: [x, y, z], r: [-xr, yr, zr] };
}

/** Same pose with some fields changed. */
export const withPose = (p: Pose, change: Partial<Pose>): Pose => ({ ...p, ...change });

// ---- Common positions -----------------------------------------------------------------------

export const UP: V3 = [0, 1, 0];
export const FORWARD: V3 = [0, 0, 1];

/** Standing tall, feet hip-width, arms by the sides. */
export function standing(over: Partial<Pose> = {}): Pose {
  const hip: V3 = [0, 0.95, 0];
  return {
    hip,
    spine: UP,
    facing: FORWARD,
    hands: hands(hip, UP, FORWARD, [0, -0.52, 0.06]),
    feet: feet(0.14, BODY.ankle, 0.02),
    ...over,
  };
}

/** Hip hinge: chest down `angle` degrees from upright, hips back, soft knees. */
export function hinge(angle: number, over: Partial<Pose> = {}): Pose {
  const a = deg(angle);
  const spine: V3 = [0, Math.cos(a), Math.sin(a)];
  const facing: V3 = [0, -Math.sin(a), Math.cos(a)];
  const hip: V3 = [0, 0.95 - 0.12 * Math.sin(a), -0.2 * Math.sin(a)];
  return {
    hip,
    spine,
    facing,
    hands: { l: [0.2, 0.4, 0.1], r: [-0.2, 0.4, 0.1] },
    feet: feet(0.14, BODY.ankle, 0.04),
    knees: [0, 0, 1],
    ...over,
  };
}

/** Sitting on a machine seat (top 0.50 m), back against the pad, feet on the floor. */
export function seated(over: Partial<Pose> = {}): Pose {
  const spine: V3 = [0, 1, -0.06];
  const hip: V3 = [0, 0.585, -0.02];
  return {
    hip,
    spine,
    facing: FORWARD,
    hands: hands(hip, spine, FORWARD, [0.2, -0.3, 0.05]),
    feet: feet(0.17, BODY.ankle, 0.45),
    ...over,
  };
}

/** Lying face up on a bench (pad top 0.45 m), head toward −z, feet on the floor. */
export function supine(over: Partial<Pose> = {}): Pose {
  const spine: V3 = [0, 0, -1];
  const facing: V3 = [0, 1, 0];
  const hip: V3 = [0, 0.565, 0.22];
  return {
    hip,
    spine,
    facing,
    hands: hands(hip, spine, facing, [0.5, 0, 0.05]),
    feet: feet(0.3, BODY.ankle, 0.62),
    knees: [0, 1, 0.2],
    toes: [0, 0, 1],
    ...over,
  };
}

/** Lying back on an incline bench at `angle` degrees (seat top 0.45 m). */
export function incline(angle: number, over: Partial<Pose> = {}): Pose {
  const a = deg(angle);
  const spine: V3 = [0, Math.sin(a), -Math.cos(a)];
  const facing: V3 = [0, Math.cos(a), Math.sin(a)];
  const hip: V3 = [0, 0.56, 0.12];
  return {
    hip,
    spine,
    facing,
    hands: hands(hip, spine, facing, [0.5, 0, 0.05]),
    feet: feet(0.28, BODY.ankle, 0.55),
    knees: [0, 1, 0.3],
    toes: [0, 0, 1],
    ...over,
  };
}

/** Lying face up on the floor (mat), head toward −z. */
export function floorBack(over: Partial<Pose> = {}): Pose {
  const spine: V3 = [0, 0, -1];
  const facing: V3 = [0, 1, 0];
  const hip: V3 = [0, 0.11, 0.25];
  return {
    hip,
    spine,
    facing,
    hands: hands(hip, spine, facing, [0, -0.5, 0.12]),
    feet: feet(0.14, 0.09, 0.95),
    knees: [0, 1, 0],
    toes: [0, 0.3, 1],
    ...over,
  };
}

/**
 * Face down in a straight line from the toes (or knees) to the shoulders, shoulders at height
 * `shoulderY`, wrists on the floor at `handZ` (push-ups and planks).
 */
export function prone(
  pivot: 'toes' | 'knees',
  shoulderY: number,
  handZ: number,
  onForearms = false,
): Pose {
  const base =
    pivot === 'toes' ? { z: 0.78, y: 0.12, len: BODY.leg } : { z: 0.4, y: 0.07, len: BODY.thigh };
  const total = base.len + BODY.shoulderUp;
  const s = Math.max(-0.2, Math.min(0.9, (shoulderY - base.y) / total));
  const c = Math.sqrt(1 - s * s);
  const spine: V3 = [0, s, -c];
  const facing: V3 = [0, -c, -s];
  const hip: V3 = [0, base.y + base.len * s, base.z - base.len * c];
  const wristY = onForearms ? 0.06 : 0.04;
  // Face down with the head toward −z, his left side is at −x.
  const lx = Math.sign(axes(spine, facing).left[0]) || 1;
  const feetPose =
    pivot === 'toes'
      ? feet(0.12 * lx, base.y, base.z)
      : feet(0.12 * lx, base.y + 0.17, base.z + 0.42); // shins up behind the knees
  return {
    hip,
    spine,
    facing,
    hands: { l: [0.26 * lx, wristY, handZ], r: [-0.26 * lx, wristY, handZ] },
    feet: feetPose,
    // Push-ups: elbows bend up and back. Forearm planks: elbows rest on the floor.
    elbows: onForearms ? [0, -1, 0.3] : [0.5, 1, 0.6],
    knees: pivot === 'toes' ? [0, -1, 0] : [0, -1, -0.2],
    toes: [0, -1, 0.3],
    palms: [0, -1, 0],
  };
}

/** Hanging from a bar at height `barY`, hands `width` apart, body under the bar. */
export function hanging(barY: number, width: number, over: Partial<Pose> = {}): Pose {
  const hip: V3 = [0, barY - BODY.arm - BODY.shoulderUp + 0.03, 0]; // arms nearly straight
  return {
    hip,
    spine: UP,
    facing: FORWARD,
    hands: { l: [width / 2, barY, 0], r: [-width / 2, barY, 0] },
    feet: feet(0.1, hip[1] - BODY.leg + 0.02, 0.05),
    knees: [0, 0, 1],
    toes: [0, -1, 0.4],
    palms: [0, 0, 1],
    ...over,
  };
}

// ---- Cameras ---------------------------------------------------------------------------------

export const CAM = {
  front: { yaw: 30, height: 1.45, dist: 4.1, target: [0, 0.95, 0] } as CameraSpec,
  frontLow: { yaw: 35, height: 1.2, dist: 4.0, target: [0, 0.7, 0.1] } as CameraSpec,
  side: { yaw: 90, height: 1.2, dist: 4.1, target: [0, 0.8, 0] } as CameraSpec,
  sideLow: { yaw: 75, height: 0.95, dist: 3.8, target: [0, 0.45, 0.1] } as CameraSpec,
  behind: { yaw: 155, height: 1.5, dist: 4.1, target: [0, 1.05, 0] } as CameraSpec,
  high: { yaw: 40, height: 2.4, dist: 3.8, target: [0, 0.7, 0] } as CameraSpec,
  hang: { yaw: 70, height: 1.75, dist: 4.6, target: [0, 1.45, 0.1] } as CameraSpec,
};

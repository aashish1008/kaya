/**
 * A side-view stick figure for exercise animations. Angles are absolute, in degrees,
 * SVG convention (y points down): 0 = right, 90 = down, -90 = up, 180 = left.
 * The figure faces right. Limb lengths are fixed, so interpolating angles never
 * stretches a limb.
 */
export type Limb = { upper: number; lower: number };
export type Leg = { thigh: number; shin: number; foot: number };

export type Pose = {
  /** Hip position in the 200 × 160 view box. */
  hip: { x: number; y: number };
  /** Direction from hip to shoulders. */
  torso: number;
  /** Direction from shoulders to head (defaults to the torso direction). */
  neck?: number;
  /** Near (drawn on top) and far arm / leg. */
  arm: Limb;
  farArm?: Limb;
  leg: Leg;
  farLeg?: Leg;
};

export const LEN = {
  torso: 44,
  neck: 6,
  head: 9,
  upper: 25,
  lower: 24,
  thigh: 33,
  shin: 32,
  foot: 11,
};

export type Point = { x: number; y: number };
export type Joints = {
  hip: Point;
  shoulder: Point;
  head: Point;
  elbow: Point;
  hand: Point;
  farElbow: Point;
  farHand: Point;
  knee: Point;
  ankle: Point;
  toe: Point;
  farKnee: Point;
  farAnkle: Point;
  farToe: Point;
};

const rad = (deg: number) => (deg * Math.PI) / 180;
const step = (p: Point, deg: number, len: number): Point => ({
  x: p.x + Math.cos(rad(deg)) * len,
  y: p.y + Math.sin(rad(deg)) * len,
});

export function joints(p: Pose): Joints {
  const shoulder = step(p.hip, p.torso, LEN.torso);
  const head = step(shoulder, p.neck ?? p.torso, LEN.neck + LEN.head);
  const arm = (l: Limb) => {
    const elbow = step(shoulder, l.upper, LEN.upper);
    return { elbow, hand: step(elbow, l.lower, LEN.lower) };
  };
  const leg = (l: Leg) => {
    const knee = step(p.hip, l.thigh, LEN.thigh);
    const ankle = step(knee, l.shin, LEN.shin);
    return { knee, ankle, toe: step(ankle, l.foot, LEN.foot) };
  };
  const near = arm(p.arm);
  const far = arm(p.farArm ?? p.arm);
  const nl = leg(p.leg);
  const fl = leg(p.farLeg ?? p.leg);
  return {
    hip: p.hip,
    shoulder,
    head,
    elbow: near.elbow,
    hand: near.hand,
    farElbow: far.elbow,
    farHand: far.hand,
    knee: nl.knee,
    ankle: nl.ankle,
    toe: nl.toe,
    farKnee: fl.knee,
    farAnkle: fl.ankle,
    farToe: fl.toe,
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Shortest way round, so 170° → -170° turns 20°, not 340°. */
const lerpAngle = (a: number, b: number, t: number) => {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return a + d * t;
};
const lerpLimb = (a: Limb, b: Limb, t: number): Limb => ({
  upper: lerpAngle(a.upper, b.upper, t),
  lower: lerpAngle(a.lower, b.lower, t),
});
const lerpLeg = (a: Leg, b: Leg, t: number): Leg => ({
  thigh: lerpAngle(a.thigh, b.thigh, t),
  shin: lerpAngle(a.shin, b.shin, t),
  foot: lerpAngle(a.foot, b.foot, t),
});

export function blend(a: Pose, b: Pose, t: number): Pose {
  return {
    hip: { x: lerp(a.hip.x, b.hip.x, t), y: lerp(a.hip.y, b.hip.y, t) },
    torso: lerpAngle(a.torso, b.torso, t),
    neck: lerpAngle(a.neck ?? a.torso, b.neck ?? b.torso, t),
    arm: lerpLimb(a.arm, b.arm, t),
    farArm: lerpLimb(a.farArm ?? a.arm, b.farArm ?? b.arm, t),
    leg: lerpLeg(a.leg, b.leg, t),
    farLeg: lerpLeg(a.farLeg ?? a.leg, b.farLeg ?? b.leg, t),
  };
}

/**
 * One rep: start → finish (the effort, ~1 s), short hold, finish → start (the controlled
 * return, ~2 s), short hold. Returns 0–1 progress towards the finish pose.
 */
export const REP_MS = 4000;
export function repProgress(ms: number): number {
  const t = (ms % REP_MS) / REP_MS;
  const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
  if (t < 0.25) return ease(t / 0.25);
  if (t < 0.35) return 1;
  if (t < 0.85) return 1 - ease((t - 0.35) / 0.5);
  return 0;
}

/**
 * Two-joint arm: the angles (upper, lower) that put the hand exactly at `hand` for a
 * shoulder at `shoulder`. `bend` 1 puts the elbow on the clockwise side, -1 the other.
 * If the hand is out of reach the arm points straight at it.
 */
export function reach(shoulder: Point, hand: Point, bend: 1 | -1): Limb {
  const dx = hand.x - shoulder.x;
  const dy = hand.y - shoulder.y;
  const d = Math.min(Math.hypot(dx, dy), LEN.upper + LEN.lower - 1e-9);
  const toHand = Math.atan2(dy, dx);
  const cosA = (LEN.upper ** 2 + d ** 2 - LEN.lower ** 2) / (2 * LEN.upper * d);
  const a = Math.acos(Math.max(-1, Math.min(1, cosA)));
  const upper = toHand + bend * a;
  const elbow = {
    x: shoulder.x + Math.cos(upper) * LEN.upper,
    y: shoulder.y + Math.sin(upper) * LEN.upper,
  };
  const lower = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
  const deg = (r: number) => (r * 180) / Math.PI;
  return { upper: deg(upper), lower: deg(lower) };
}

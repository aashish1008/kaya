import * as THREE from 'three';
import type { Man } from './man';
import type { Contacts, Grip, Motion3D, Pose, Side, V3 } from './types';
import { BODY, rel, shoulder } from './motions/body';

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Quaternion();

/** Turn `bone` (shortest arc) so the line from it to `child` points along `dir` (world). */
export function aimBone(bone: THREE.Bone, child: THREE.Object3D, dir: THREE.Vector3): void {
  bone.updateWorldMatrix(true, true);
  const cur = child.getWorldPosition(tmpA).sub(bone.getWorldPosition(tmpB)).normalize();
  const delta = new THREE.Quaternion().setFromUnitVectors(cur, dir.clone().normalize());
  setWorldQuaternion(bone, delta.multiply(bone.getWorldQuaternion(tmpQ)));
}

/**
 * Turn `bone` fully: its line to `child` along `dir`, and the vector that is `frontRest` in
 * world space now (e.g. the chest's forward) pointing as close to `front` as possible.
 */
export function orientBone(
  bone: THREE.Bone,
  child: THREE.Object3D,
  dir: THREE.Vector3,
  frontRest: THREE.Vector3,
  front: THREE.Vector3,
): void {
  bone.updateWorldMatrix(true, true);
  const d0 = child
    .getWorldPosition(new THREE.Vector3())
    .sub(bone.getWorldPosition(tmpB))
    .normalize();
  const basis = (d: THREE.Vector3, f: THREE.Vector3) => {
    const y = d.clone().normalize();
    const z = f
      .clone()
      .sub(y.clone().multiplyScalar(f.dot(y)))
      .normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    return new THREE.Matrix4().makeBasis(x, y, z);
  };
  const from = basis(d0, frontRest);
  const to = basis(dir, front);
  const rot = new THREE.Quaternion().setFromRotationMatrix(to.multiply(from.invert()));
  setWorldQuaternion(bone, rot.multiply(bone.getWorldQuaternion(tmpQ)));
}

function setWorldQuaternion(bone: THREE.Object3D, q: THREE.Quaternion): void {
  const parent = bone.parent;
  const pq = parent ? parent.getWorldQuaternion(tmpP).invert() : new THREE.Quaternion();
  bone.quaternion.copy(pq.multiply(q));
  bone.updateWorldMatrix(false, true);
}

/**
 * Two-joint IK: the elbow (or knee) position for a root at `a`, segment lengths l1 and l2,
 * reaching `target`, bending toward `pole`. Out of reach → the limb points straight at it.
 */
export function solveTwoBone(
  a: THREE.Vector3,
  l1: number,
  l2: number,
  target: THREE.Vector3,
  pole: THREE.Vector3,
): THREE.Vector3 {
  const toT = target.clone().sub(a);
  const dist = Math.min(Math.max(toT.length(), Math.abs(l1 - l2) + 1e-6), l1 + l2 - 1e-6);
  const axis = toT.normalize();
  const along = (l1 * l1 + dist * dist - l2 * l2) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  let side = pole.clone().sub(axis.clone().multiplyScalar(pole.dot(axis)));
  if (side.lengthSq() < 1e-9) side = new THREE.Vector3(0, 0, 1).cross(axis);
  side.normalize();
  return a.clone().add(axis.multiplyScalar(along)).add(side.multiplyScalar(h));
}

// ---- Posing the man ---------------------------------------------------------------------

const V = (v: V3) => new THREE.Vector3(v[0], v[1], v[2]);
const mirror = (v: V3): V3 => [-v[0], v[1], v[2]];
const lerp3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const lerpDir = (a: V3, b: V3, t: number): V3 => {
  const v = V(lerp3(a, b, t)).normalize();
  return [v.x, v.y, v.z];
};

/** Blend two positions: points move in straight lines, directions turn smoothly. */
export function blendPose(a: Pose, b: Pose, t: number): Pose {
  const opt = (x: V3 | undefined, y: V3 | undefined) => (x && y ? lerpDir(x, y, t) : (x ?? y));
  const out: Pose = {
    hip: lerp3(a.hip, b.hip, t),
    spine: lerpDir(a.spine, b.spine, t),
    facing: lerpDir(a.facing, b.facing, t),
    hands: { l: lerp3(a.hands.l, b.hands.l, t), r: lerp3(a.hands.r, b.hands.r, t) },
    feet: { l: lerp3(a.feet.l, b.feet.l, t), r: lerp3(a.feet.r, b.feet.r, t) },
  };
  const fields = ['head', 'elbows', 'knees', 'toes', 'palms'] as const;
  for (const f of fields) {
    const v = opt(a[f], b[f]);
    if (v) out[f] = v;
  }
  return out;
}

const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;

/** Put the man in `pose` (world space). Returns where hands and feet are (for the equipment). */
export function applyPose(man: Man, pose: Pose, grip: Grip = 'closed'): Contacts {
  const b = man.bones;
  const bone = (n: string) => {
    const x = b[n];
    if (!x) throw new Error(`Missing bone ${n}`);
    return x;
  };
  for (const [n, q] of Object.entries(man.rest)) b[n]?.quaternion.copy(q);
  man.root.position.set(0, 0, 0);
  man.root.updateMatrixWorld(true);

  const spine = V(pose.spine).normalize();
  const facing = V(pose.facing).normalize();
  // Pelvis: whole body turns so the spine and chest point where asked.
  // The line pelvis → neck (the whole spine with its natural curve) points along `spine`.
  orientBone(bone('pelvis'), bone('neck_01'), spine, new THREE.Vector3(0, 0, 1), facing);
  // The spine keeps its natural curve (it rides on the pelvis); the head turns only when asked.
  if (pose.head) aimBone(bone('neck_01'), bone('head'), V(pose.head).normalize());

  // Hips to their place.
  const pelvisAt = bone('pelvis').getWorldPosition(new THREE.Vector3());
  man.root.position.add(V(pose.hip).sub(pelvisAt));
  man.root.updateMatrixWorld(true);

  const contacts = {} as Contacts;
  for (const side of ['l', 'r'] as Side[]) {
    const m = side === 'r' ? mirror : (v: V3) => v;
    // Arm: shoulder → elbow → wrist on the hand target.
    const upper = bone(`upperarm_${side}`);
    const lower = bone(`lowerarm_${side}`);
    const hand = bone(`hand_${side}`);
    const sh = upper.getWorldPosition(new THREE.Vector3());
    const l1 = lower.getWorldPosition(new THREE.Vector3()).distanceTo(sh);
    const l2 = hand.getWorldPosition(new THREE.Vector3()).distanceTo(lower.getWorldPosition(tmpA));
    const elbowPole = V(m(pose.elbows ?? [0.6, -0.3, -0.7]));
    const handT = V(pose.hands[side]);
    const elbow = solveTwoBone(sh, l1, l2, handT, elbowPole);
    aimBone(upper, lower, elbow.clone().sub(sh));
    aimBone(lower, hand, handT.clone().sub(elbow));
    // Hand: continue the forearm, palm facing the asked way, fingers wrapped for a grip.
    const forearm = handT.clone().sub(elbow).normalize();
    const palm = V(m(pose.palms ?? [-1, 0, 0]));
    orientHand(man, side, forearm, palm);
    if (grip === 'closed') curlFingers(man, side, forearm, palm);
    const w = hand.getWorldPosition(new THREE.Vector3());
    contacts[`hand_${side}`] = [w.x, w.y, w.z];
    const knuckle = man.bones[`middle_01_${side}`]?.getWorldPosition(new THREE.Vector3()) ?? w;
    const g = w.clone().lerp(knuckle, 0.75).addScaledVector(palm, 0.02);
    contacts[`grip_${side}`] = [g.x, g.y, g.z];

    // Leg: hip → knee → ankle on the foot target.
    const thigh = bone(`thigh_${side}`);
    const calf = bone(`calf_${side}`);
    const foot = bone(`foot_${side}`);
    const hp = thigh.getWorldPosition(new THREE.Vector3());
    const k1 = calf.getWorldPosition(new THREE.Vector3()).distanceTo(hp);
    const k2 = foot.getWorldPosition(new THREE.Vector3()).distanceTo(calf.getWorldPosition(tmpA));
    const footT = V(pose.feet[side]);
    const knee = solveTwoBone(hp, k1, k2, footT, V(m(pose.knees ?? pose.facing)));
    aimBone(thigh, calf, knee.clone().sub(hp));
    aimBone(calf, foot, footT.clone().sub(knee));
    const toes = pose.toes ? V(m(pose.toes)) : new THREE.Vector3(facing.x, 0, facing.z);
    if (toes.lengthSq() < 1e-6) toes.set(0, 0, 1);
    aimBone(foot, bone(`ball_${side}`), toes.normalize().add(new THREE.Vector3(0, -0.35, 0)));
    const f = foot.getWorldPosition(new THREE.Vector3());
    contacts[`foot_${side}`] = [f.x, f.y, f.z];
    const kn = calf.getWorldPosition(new THREE.Vector3());
    contacts[`knee_${side}`] = [kn.x, kn.y, kn.z];
    const sp = upper.getWorldPosition(new THREE.Vector3());
    contacts[`shoulder_${side}`] = [sp.x, sp.y, sp.z];
  }
  const hp = bone('pelvis').getWorldPosition(new THREE.Vector3());
  contacts.hip = [hp.x, hp.y, hp.z];
  return contacts;
}

/** Restful palm reference: at rest the palms face the thighs (−x for the left hand). */
const palmRest = new Map<string, THREE.Vector3>();

function orientHand(man: Man, side: Side, forearm: THREE.Vector3, palm: THREE.Vector3): void {
  const hand = man.bones[`hand_${side}`];
  const middle = man.bones[`middle_01_${side}`];
  if (!hand || !middle) return;
  const key = `${side}`;
  if (!palmRest.has(key)) {
    // Palm direction in the hand's own frame, measured once from the rest pose.
    const restQ = new THREE.Quaternion();
    let o: THREE.Object3D | null = hand;
    const chain: THREE.Object3D[] = [];
    while (o) {
      chain.unshift(o);
      o = o.parent;
    }
    for (const c of chain) restQ.multiply(man.rest[c.name] ?? c.quaternion);
    palmRest.set(
      key,
      new THREE.Vector3(side === 'l' ? -1 : 1, 0, 0).applyQuaternion(restQ.invert()),
    );
  }
  const local = palmRest.get(key) ?? new THREE.Vector3(-1, 0, 0);
  const front = local.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()));
  orientBone(hand, middle, forearm, front, palm);
}

function curlFingers(man: Man, side: Side, forearm: THREE.Vector3, palm: THREE.Vector3): void {
  const curl = [55, 120, 175].map((d) => (d * Math.PI) / 180);
  for (const f of FINGERS) {
    for (let k = 1; k <= 2; k++) {
      const bone = man.bones[`${f}_0${k}_${side}`];
      const child = man.bones[`${f}_0${k + 1}_${side}`];
      const a = curl[k - 1] ?? 0;
      if (bone && child) {
        aimBone(
          bone,
          child,
          forearm.clone().multiplyScalar(Math.cos(a)).addScaledVector(palm, Math.sin(a)),
        );
      }
    }
  }
  const t1 = man.bones[`thumb_01_${side}`];
  const t2 = man.bones[`thumb_02_${side}`];
  const t3 = man.bones[`thumb_03_${side}`];
  if (t1 && t2) aimBone(t1, t2, forearm.clone().multiplyScalar(0.55).addScaledVector(palm, 0.8));
  if (t2 && t3) aimBone(t2, t3, forearm.clone().multiplyScalar(0.6).addScaledVector(palm, 0.9));
}

type P3 = readonly [number, number, number];
const sub3 = (a: P3, b: P3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a: P3, b: P3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const len3 = (a: P3) => Math.hypot(a[0], a[1], a[2]);
const mul3 = (a: P3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];

/** Between two offsets from a pivot: direction turns along the arc, length changes evenly. */
export function arcOffset(a: P3, b: P3, t: number): V3 {
  const la = len3(a);
  const lb = len3(b);
  const length = la + (lb - la) * t;
  if (la < 1e-9 || lb < 1e-9) return lerp3(a as V3, b as V3, t);
  const ua = mul3(a, 1 / la);
  const ub = mul3(b, 1 / lb);
  const dot = Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1] + ua[2] * ub[2]));
  const angle = Math.acos(dot);
  let dir: V3;
  if (angle < 1e-4) dir = lerp3(ua, ub, t);
  else {
    const k = Math.sin(angle);
    dir = add3(mul3(ua, Math.sin((1 - t) * angle) / k), mul3(ub, Math.sin(t * angle) / k));
  }
  const n = len3(dir) || 1;
  return mul3(dir, length / n);
}

const hipJointOf = (p: Pose, side: Side): V3 =>
  rel(p.hip, p.spine, p.facing, side, [0, -0.01, BODY.hipOut]);
const shoulderOf = (p: Pose, side: Side): V3 => shoulder(p.hip, p.spine, p.facing, side);

/** Straight-line blend, then the hands and feet moved onto their arcs (Motion3D.handArc/footArc). */
function blendStep(m: Motion3D, a: Pose, b: Pose, t: number): Pose {
  const out = blendPose(a, b, t);
  if (!m.handArc && !m.footArc) return out;
  const hands = { ...out.hands };
  const feetOut = { ...out.feet };
  let elbows = out.elbows;
  for (const side of ['l', 'r'] as Side[]) {
    if (m.handArc) {
      const sa = shoulderOf(a, side);
      const sb = shoulderOf(b, side);
      const s = shoulderOf(out, side);
      if (m.handArc === 'shoulder') {
        hands[side] = add3(s, arcOffset(sub3(a.hands[side], sa), sub3(b.hands[side], sb), t));
      } else {
        const straightA = len3(sub3(a.hands[side], sa)) >= len3(sub3(b.hands[side], sb));
        const u = straightA ? sub3(a.hands[side], sa) : sub3(b.hands[side], sb);
        const e = mul3(u, BODY.upperArm / (len3(u) || 1));
        const fa = sub3(a.hands[side], add3(sa, e));
        const fb = sub3(b.hands[side], add3(sb, e));
        hands[side] = add3(add3(s, e), arcOffset(fa, fb, t));
        // Bend toward that elbow, so the solver keeps it where the arc turns (left side; the
        // right one mirrors x in applyPose).
        if (side === 'l') elbows = e;
      }
    }
    if (m.footArc === 'hip') {
      const ja = hipJointOf(a, side);
      const jb = hipJointOf(b, side);
      feetOut[side] = add3(
        hipJointOf(out, side),
        arcOffset(sub3(a.feet[side], ja), sub3(b.feet[side], jb), t),
      );
    }
  }
  return elbows ? { ...out, hands, feet: feetOut, elbows } : { ...out, hands, feet: feetOut };
}

/** Pose for a motion at progress t (0 start → 1 finish; holds stay at the finish). */
export function motionPose(m: Motion3D, t: number): Pose {
  if (m.hold) return m.finish;
  const v = m.via;
  if (v && v.t > 0 && v.t < 1) {
    return t <= v.t
      ? blendStep(m, m.start, v.pose, t / v.t)
      : blendStep(m, v.pose, m.finish, (t - v.t) / (1 - v.t));
  }
  return blendStep(m, m.start, m.finish, t);
}

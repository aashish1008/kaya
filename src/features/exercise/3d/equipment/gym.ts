import * as THREE from 'three';
import type { Contacts, EquipmentSpec, V3 } from '../types';
import {
  MAT,
  barGroup,
  barbell,
  box,
  dumbbell,
  mid,
  pad,
  placeTube,
  plateDisc,
  tube,
  weightStack,
} from './parts';

type Piece = { group: THREE.Group; update(c: Contacts): void };

/**
 * Where the equipment stands, shared with the motions (metres; man faces +z, x = his left).
 * Benches: pad top 0.45 m. Seated machines: seat top 0.50 m, back pad front at z = −0.17.
 */
export const LAYOUT = {
  benchTop: 0.45,
  benchHinge: 0.05, // flat/incline bench: where the seat meets the back pad (z)
  seatTop: 0.5,
  backPadZ: -0.17,
  pullupBarY: 2.42,
  dipBarY: 1.12,
  dipBarX: 0.27,
} as const;

const none = () => {};

function bench(g: THREE.Group, angle: number, z0: number): void {
  const top = LAYOUT.benchTop;
  const hinge = z0;
  if (angle <= 1) {
    pad(g, 0.3, 0.08, 1.22, 0, top - 0.04, hinge - 0.21).rotation.x = 0;
  } else {
    pad(g, 0.3, 0.08, 0.42, 0, top - 0.04, hinge + 0.2);
    const a = (angle * Math.PI) / 180;
    const len = 0.82;
    const back = pad(g, 0.3, 0.08, len, 0, 0, 0);
    back.position.set(0, top - 0.04 + (Math.sin(a) * len) / 2, hinge - (Math.cos(a) * len) / 2);
    back.rotation.x = a;
    tube(
      g,
      0.025,
      MAT.steel,
      [0, 0.12, hinge - 0.1],
      [0, top - 0.06 + Math.sin(a) * 0.45, hinge - Math.cos(a) * 0.45],
    );
  }
  // Frame and feet.
  tube(g, 0.03, MAT.steel, [0, top - 0.09, hinge - 0.75], [0, top - 0.09, hinge + 0.38]);
  for (const z of [hinge - 0.72, hinge + 0.34]) {
    tube(g, 0.028, MAT.steel, [0, 0.04, z], [0, top - 0.09, z]);
    box(g, 0.46, 0.05, 0.07, MAT.dark, 0, 0.025, z);
  }
}

function rack(g: THREE.Group, z: number, pins: number, hooks: number): void {
  for (const x of [-0.62, 0.62]) {
    for (const dz of [0, -0.6]) {
      box(g, 0.075, 2.2, 0.075, MAT.steel, x, 1.1, z + dz);
      for (let y = 0.3; y < 2.1; y += 0.05)
        box(g, 0.077, 0.012, 0.012, MAT.dark, x, y, z + dz + 0.038);
    }
    tube(g, 0.02, MAT.chrome, [x * 0.97, pins, z + 0.1], [x * 0.97, pins, z - 0.7]); // safety pins
    box(g, 0.08, 0.08, 0.09, MAT.dark, x, hooks - 0.04, z + 0.07); // J-hooks
    box(g, 0.08, 0.06, 0.66, MAT.steel, x, 2.17, z - 0.3);
  }
  box(g, 1.32, 0.06, 0.06, MAT.steel, 0, 2.17, z - 0.6);
  box(g, 1.4, 0.03, 0.9, MAT.rubber, 0, 0.015, z - 0.2);
}

/** A seat and back pad for seated machines; `recline` in degrees from vertical. */
function seat(g: THREE.Group, recline = 8, backPad = true): void {
  const top = LAYOUT.seatTop;
  pad(g, 0.42, 0.09, 0.42, 0, top - 0.045, 0.06);
  const a = (recline * Math.PI) / 180;
  if (backPad) {
    const back = pad(g, 0.38, 0.75, 0.09, 0, 0, 0);
    back.position.set(0, top + 0.4 * Math.cos(a), LAYOUT.backPadZ - 0.05 - 0.4 * Math.sin(a));
    back.rotation.x = -a;
    tube(g, 0.03, MAT.steel, [0, 0.4, -0.28], [0, top + 0.7, -0.28 - 0.6 * Math.sin(a)]);
  }
  tube(g, 0.035, MAT.steel, [0, 0.04, 0.05], [0, top - 0.09, 0.05]);
  box(g, 0.8, 0.05, 1.0, MAT.dark, 0, 0.025, -0.1);
}

/** A tall machine frame behind the seat with a weight stack. */
function frame(g: THREE.Group, h = 2.1, z = -0.45): void {
  for (const x of [-0.55, 0.55]) box(g, 0.08, h, 0.08, MAT.steel, x, h / 2, z);
  box(g, 1.18, 0.08, 0.08, MAT.steel, 0, h, z);
  weightStack(g, 0, z + Math.sign(z) * 0.17, h - 0.2);
}

/** Lever arm from a fixed pivot to a moving handle (with a rubber grip). */
function lever(g: THREE.Group, r = 0.024) {
  const arm = tube(g, r, MAT.steel);
  const grip = tube(g, 0.019, MAT.grip);
  const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 20), MAT.dark);
  g.add(pivot);
  return {
    place(p: V3, hand: V3, gripDir: V3 = [0, 0.1, 0]) {
      pivot.position.set(...p);
      placeTube(arm, p, hand);
      placeTube(
        grip,
        [hand[0] - gripDir[0], hand[1] - gripDir[1], hand[2] - gripDir[2]],
        [hand[0] + gripDir[0], hand[1] + gripDir[1], hand[2] + gripDir[2]],
      );
    },
  };
}

function cable(g: THREE.Group, spec: Extract<EquipmentSpec, { kind: 'cable' }>, tower = true) {
  const [px, py, pz] = spec.pulley;
  const sx = Math.sign(px) || 1;
  const towerX = Math.abs(px) > 0.3 ? px + sx * 0.12 : px;
  const towerZ = Math.abs(px) > 0.3 ? pz : pz + Math.sign(pz || 1) * 0.12;
  if (tower) {
    for (const dx of [-0.16, 0.16]) box(g, 0.07, 2.2, 0.07, MAT.steel, towerX + dx, 1.1, towerZ);
    box(g, 0.4, 0.06, 0.1, MAT.steel, towerX, 2.2, towerZ);
    box(g, 0.5, 0.04, 0.5, MAT.dark, towerX, 0.02, towerZ);
  }
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 20), MAT.dark);
  wheel.position.set(px, py, pz);
  wheel.rotation.z = Math.PI / 2;
  g.add(wheel);
  // Only the attachment in use is built (hidden parts would still count in the bounds).
  const line = tube(g, 0.004, MAT.cable, spec.pulley, [px, py - 0.3, pz]);
  const rope = spec.attach === 'rope';
  const ropeL = rope ? tube(g, 0.012, MAT.grip, spec.pulley, spec.pulley) : null;
  const ropeR = rope ? tube(g, 0.012, MAT.grip, spec.pulley, spec.pulley) : null;
  const bar = spec.attach === 'bar' || spec.attach === 'vbar' ? barGroup(g) : null;
  if (bar && spec.attach === 'bar') tube(bar.group, 0.014, MAT.chrome, [-0.3, 0, 0], [0.3, 0, 0]);
  if (bar && spec.attach === 'vbar') {
    tube(bar.group, 0.016, MAT.chrome, [-0.08, 0, 0], [0, 0, 0.12]);
    tube(bar.group, 0.016, MAT.chrome, [0.08, 0, 0], [0, 0, 0.12]);
  }
  const handle =
    spec.attach === 'handle' ? tube(g, 0.016, MAT.grip, spec.pulley, spec.pulley) : null;
  return (c: Contacts) => {
    const a: V3 =
      spec.hand === 'both' ? mid(c.grip_l, c.grip_r) : spec.hand === 'l' ? c.grip_l : c.grip_r;
    if (ropeL && ropeR) {
      const knot: V3 = [
        a[0] + (px - a[0]) * 0.12,
        a[1] + (py - a[1]) * 0.12,
        a[2] + (pz - a[2]) * 0.12,
      ];
      placeTube(line, spec.pulley, knot);
      placeTube(ropeL, knot, c.grip_l);
      placeTube(ropeR, knot, c.grip_r);
      return;
    }
    placeTube(line, spec.pulley, a);
    if (bar && spec.attach === 'bar') bar.place(c.grip_r, c.grip_l);
    else if (bar) bar.place([a[0] - 0.08, a[1], a[2]], [a[0] + 0.08, a[1], a[2]]);
    if (handle) placeTube(handle, [a[0], a[1] - 0.06, a[2]], [a[0], a[1] + 0.06, a[2]]);
  };
}

/** Build one piece of equipment. */
export function buildPiece(spec: EquipmentSpec): Piece {
  const g = new THREE.Group();
  let update: (c: Contacts) => void = none;
  switch (spec.kind) {
    case 'mat':
      box(g, 0.62, 0.012, 1.85, MAT.rubber, 0, 0.006, -0.2);
      break;
    case 'bench':
      bench(g, spec.angle, spec.z ?? LAYOUT.benchHinge);
      break;
    case 'rack':
      rack(g, spec.z, spec.pins, spec.hooks);
      break;
    case 'barbell': {
      const bar = barbell(g, spec.ez);
      update = (c) => bar.place(c.grip_r, c.grip_l);
      break;
    }
    case 'dumbbells': {
      const l = dumbbell(g);
      const r = dumbbell(g);
      if (spec.hold === 'l' || spec.hold === 'goblet') g.remove(r);
      if (spec.hold === 'r') g.remove(l);
      update = (c) => {
        if (spec.hold === 'goblet') {
          const m = mid(c.grip_l, c.grip_r);
          l.position.set(m[0], m[1] - 0.06, m[2]);
          l.rotation.set(0, 0, Math.PI / 2);
          return;
        }
        // Handle across the palm: along the line from the wrist to the palm centre's side.
        for (const [d, w, gp] of [
          [l, c.hand_l, c.grip_l],
          [r, c.hand_r, c.grip_r],
        ] as const) {
          d.position.set(...gp);
          const fore = new THREE.Vector3(gp[0] - w[0], gp[1] - w[1], gp[2] - w[2]).normalize();
          const across =
            spec.axis === 'forward'
              ? new THREE.Vector3(1, 0, 0).cross(fore) // neutral grip: handle front to back
              : new THREE.Vector3(0, 1, 0).cross(fore);
          if (across.lengthSq() < 1e-4)
            across.set(spec.axis === 'forward' ? 0 : 1, 0, spec.axis === 'forward' ? 1 : 0);
          d.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), across.normalize());
        }
      };
      break;
    }
    case 'smith': {
      for (const x of [-0.62, 0.62]) {
        box(g, 0.08, 2.25, 0.08, MAT.steel, x, 1.125, -0.05);
        tube(g, 0.016, MAT.chrome, [x * 0.9, 0.1, -0.05], [x * 0.9, 2.15, -0.05]);
      }
      box(g, 1.32, 0.08, 0.08, MAT.steel, 0, 2.25, -0.05);
      box(g, 1.5, 0.03, 0.9, MAT.rubber, 0, 0.015, 0.1);
      const bar = barbell(g);
      update = (c) => {
        const m = mid(c.grip_l, c.grip_r);
        bar.place([m[0] - 1, m[1], m[2]], [m[0] + 1, m[1], m[2]]);
      };
      break;
    }
    case 'cable':
      update = cable(g, spec);
      break;
    case 'pec_deck': {
      // Reverse: he faces the chest pad, so the tower stands in front of him and the seat has no back.
      seat(g, 4, !spec.reverse);
      if (spec.reverse) {
        pad(g, 0.34, 0.6, 0.1, 0, 1.05, 0.33); // chest pad in front
        tube(g, 0.03, MAT.steel, [0, 0.5, 0.42], [0, 0.85, 0.42]);
      }
      frame(g, 2.08, spec.reverse ? 0.72 : -0.45);
      // Arm from a pivot above the shoulder: down, across, then the vertical handle in the hand.
      const deckArm = () => {
        const down = tube(g, 0.024, MAT.steel);
        const across = tube(g, 0.024, MAT.steel);
        const drop = tube(g, 0.02, MAT.steel);
        const handle = tube(g, 0.026, MAT.grip);
        return {
          update(sh: V3, gp: V3) {
            const top: V3 = [sh[0], 2.0, sh[2]];
            const elbow: V3 = [sh[0], 1.78, sh[2]];
            const over: V3 = [gp[0], 1.78, gp[2]];
            placeTube(down, top, elbow);
            placeTube(across, elbow, over);
            placeTube(drop, over, [gp[0], gp[1] + 0.1, gp[2]]);
            placeTube(handle, [gp[0], gp[1] + 0.1, gp[2]], [gp[0], gp[1] - 0.1, gp[2]]);
          },
        };
      };
      const armL = deckArm();
      const armR = deckArm();
      update = (c) => {
        armL.update(c.shoulder_l, c.grip_l);
        armR.update(c.shoulder_r, c.grip_r);
      };
      break;
    }
    case 'press_machine': {
      seat(g, spec.angle);
      frame(g);
      const l = lever(g);
      const r = lever(g);
      update = (c) => {
        // Arms pivot on the machine frame, out to the sides; handles in the hands.
        for (const [lv, sh, gp] of [
          [l, c.shoulder_l, c.grip_l],
          [r, c.shoulder_r, c.grip_r],
        ] as const) {
          lv.place([Math.sign(sh[0]) * 0.55, gp[1] + 0.2, -0.36], gp, [0, 0.07, 0]);
        }
      };
      break;
    }
    case 'lat_pulldown': {
      seat(g, 0, false); // no back pad on a pulldown seat
      // The tower stands in front of the seat, its arm reaching back over the head.
      for (const x of [-0.3, 0.3]) box(g, 0.08, 2.3, 0.08, MAT.steel, x, 1.15, 0.62);
      box(g, 0.68, 0.08, 0.08, MAT.steel, 0, 2.3, 0.62);
      box(g, 0.08, 0.08, 0.55, MAT.steel, 0, 2.28, 0.36);
      weightStack(g, 0, 0.75, 2.1);
      const thighL = pad(g, 0.14, 0.09, 0.16, 0, 0, 0);
      const thighR = pad(g, 0.14, 0.09, 0.16, 0, 0, 0);
      const pulley: V3 = [0, 2.2, 0.15];
      const line = tube(g, 0.004, MAT.cable);
      const bar = barGroup(g);
      tube(bar.group, 0.015, MAT.chrome, [-0.6, -0.06, 0], [0.6, -0.06, 0]);
      for (const s of [-1, 1])
        tube(bar.group, 0.015, MAT.chrome, [s * 0.6, -0.06, 0], [s * 0.66, 0.03, 0]);
      update = (c) => {
        thighL.position.set(c.knee_l[0], c.knee_l[1] + 0.09, c.knee_l[2] - 0.05);
        thighR.position.set(c.knee_r[0], c.knee_r[1] + 0.09, c.knee_r[2] - 0.05);
        const m = mid(c.grip_l, c.grip_r);
        bar.place([m[0] - 1, m[1] + 0.06, m[2]], [m[0] + 1, m[1] + 0.06, m[2]]);
        placeTube(line, pulley, [m[0], m[1] + 0.06, m[2]]);
      };
      break;
    }
    case 'seated_row': {
      pad(g, 0.36, 0.08, 1.0, 0, 0.4, 0.1);
      tube(g, 0.04, MAT.steel, [0, 0.05, -0.3], [0, 0.36, -0.3]);
      tube(g, 0.04, MAT.steel, [0, 0.05, 0.5], [0, 0.36, 0.5]);
      box(g, 0.5, 0.36, 0.04, MAT.dark, 0, 0.24, 0.78).rotation.x = -0.25; // foot plate
      for (const s of [-1, 1]) box(g, 0.08, 1.9, 0.08, MAT.steel, s * 0.25, 0.95, 1.05);
      box(g, 0.58, 0.08, 0.08, MAT.steel, 0, 1.9, 1.05);
      weightStack(g, 0, 1.25, 1.8);
      const update0 = cable(
        g,
        { kind: 'cable', pulley: [0, 0.32, 0.95], attach: 'vbar', hand: 'both' },
        false,
      );
      update = update0;
      break;
    }
    case 'chest_row': {
      pad(g, 0.34, 0.08, 0.36, 0, 0.5, -0.05);
      const chestPad = pad(g, 0.34, 0.62, 0.1, 0, 1.0, 0.3);
      chestPad.rotation.x = 0.35;
      tube(g, 0.04, MAT.steel, [0, 0.05, 0.1], [0, 0.46, 0.1]);
      tube(g, 0.035, MAT.steel, [0, 0.46, 0.1], [0, 0.85, 0.4]);
      box(g, 0.7, 0.04, 1.2, MAT.dark, 0, 0.02, 0.3);
      for (const s of [-1, 1]) box(g, 0.08, 1.7, 0.08, MAT.steel, s * 0.5, 0.85, 0.85);
      const l = lever(g);
      const r = lever(g);
      update = (c) => {
        l.place([0.5, 1.65, 0.85], c.grip_l, [0, 0.07, 0]);
        r.place([-0.5, 1.65, 0.85], c.grip_r, [0, 0.07, 0]);
      };
      break;
    }
    case 'leg_press': {
      // 45° sled: low seat, reclined back pad, foot plate on rails following the feet.
      pad(g, 0.42, 0.09, 0.45, 0, 0.42, -0.05);
      const back = pad(g, 0.42, 0.75, 0.09, 0, 0.75, -0.5);
      back.rotation.x = -1.0;
      for (const s of [-1, 1])
        tube(g, 0.03, MAT.chrome, [s * 0.32, 0.5, 0.35], [s * 0.32, 1.65, 1.5]);
      box(g, 0.9, 0.05, 2.1, MAT.dark, 0, 0.025, 0.45);
      for (const s of [-1, 1])
        tube(g, 0.04, MAT.steel, [s * 0.38, 0.05, 1.45], [s * 0.38, 1.65, 1.5]);
      const plate = box(g, 0.66, 0.6, 0.05, MAT.dark, 0, 0, 0);
      const pegs = [plateDisc(g, 0.225, 0.05), plateDisc(g, 0.225, 0.05)];
      update = (c) => {
        const m = mid(c.foot_l, c.foot_r);
        const y = Math.max(m[1] + 0.12, 0.3);
        plate.position.set(0, y, m[2] + 0.09);
        plate.rotation.x = -Math.PI / 4;
        pegs.forEach((p, i) => p.position.set((i ? -1 : 1) * 0.45, y, m[2] + 0.2));
      };
      break;
    }
    case 'leg_extension':
    case 'leg_curl': {
      seat(g, 8);
      frame(g, 1.7);
      const roller = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.42, 20),
        MAT.leather,
      );
      roller.rotation.z = Math.PI / 2;
      g.add(roller);
      const arm = tube(g, 0.03, MAT.steel);
      const thigh = pad(g, 0.42, 0.06, 0.16, 0, 0, 0);
      thigh.visible = spec.kind === 'leg_curl';
      update = (c) => {
        const ankle = mid(c.foot_l, c.foot_r);
        const knee = mid(c.knee_l, c.knee_r);
        // Roller in front of the shins (extension) or behind the heels (curl).
        const z = spec.kind === 'leg_extension' ? 0.07 : -0.07;
        roller.position.set(0, ankle[1] + 0.04, ankle[2] + z);
        placeTube(arm, [0.26, knee[1], knee[2]], [0.26, ankle[1] + 0.04, ankle[2] + z]);
        thigh.position.set(0, knee[1] + 0.1, knee[2] - 0.12);
      };
      break;
    }
    case 'calf_raise': {
      box(g, 0.6, 0.08, 0.3, MAT.rubber, 0, 0.04, 0.12); // step block under the balls of the feet
      for (const s of [-1, 1]) box(g, 0.08, 2.1, 0.08, MAT.steel, s * 0.45, 1.05, -0.35);
      box(g, 0.98, 0.08, 0.08, MAT.steel, 0, 2.1, -0.35);
      weightStack(g, 0, -0.55, 1.9);
      const padL = pad(g, 0.16, 0.08, 0.2, 0, 0, 0);
      const padR = pad(g, 0.16, 0.08, 0.2, 0, 0, 0);
      const beam = tube(g, 0.03, MAT.steel);
      update = (c) => {
        padL.position.set(c.shoulder_l[0] - 0.04, c.shoulder_l[1] + 0.07, c.shoulder_l[2]);
        padR.position.set(c.shoulder_r[0] + 0.04, c.shoulder_r[1] + 0.07, c.shoulder_r[2]);
        placeTube(
          beam,
          [0.45, c.shoulder_l[1] + 0.07, -0.35],
          [-0.45, c.shoulder_r[1] + 0.07, -0.35],
        );
      };
      break;
    }
    case 'pullup_bar':
    case 'dip_bars': {
      const pull = spec.kind === 'pullup_bar';
      for (const s of [-1, 1]) {
        box(g, 0.08, 2.5, 0.08, MAT.steel, s * 0.6, 1.25, -0.3);
        box(g, 0.08, 0.05, 0.9, MAT.dark, s * 0.6, 0.025, -0.1);
      }
      if (pull) {
        tube(g, 0.016, MAT.chrome, [-0.7, LAYOUT.pullupBarY, 0], [0.7, LAYOUT.pullupBarY, 0]);
        box(g, 1.28, 0.06, 0.06, MAT.steel, 0, 2.5, -0.3);
        for (const s of [-1, 1])
          tube(g, 0.025, MAT.steel, [s * 0.6, 2.47, -0.3], [s * 0.6, LAYOUT.pullupBarY, 0]);
      } else {
        for (const s of [-1, 1]) {
          tube(
            g,
            0.02,
            MAT.chrome,
            [s * LAYOUT.dipBarX, LAYOUT.dipBarY, -0.3],
            [s * LAYOUT.dipBarX, LAYOUT.dipBarY, 0.35],
          );
          tube(
            g,
            0.03,
            MAT.steel,
            [s * LAYOUT.dipBarX, LAYOUT.dipBarY, -0.3],
            [s * 0.6, LAYOUT.dipBarY, -0.3],
          );
        }
      }
      if (spec.assisted) {
        weightStack(g, 0, -0.55, 2.0);
        const knee = pad(g, 0.4, 0.07, 0.28, 0, 0, 0);
        const post = tube(g, 0.035, MAT.steel);
        update = (c) => {
          const k = mid(c.knee_l, c.knee_r);
          knee.position.set(0, k[1] - 0.08, k[2] - 0.05);
          placeTube(post, [0, k[1] - 0.12, -0.25], [0, k[1] - 0.12, k[2] - 0.05]);
        };
      }
      break;
    }
    case 'captains_chair': {
      for (const s of [-1, 1]) {
        box(g, 0.07, 1.5, 0.07, MAT.steel, s * 0.32, 0.75, -0.2);
        pad(g, 0.1, 0.06, 0.4, s * 0.28, 1.24, 0.02); // forearm pads
        tube(g, 0.02, MAT.grip, [s * 0.28, 1.22, 0.22], [s * 0.28, 1.33, 0.25]);
        box(g, 0.07, 0.05, 0.8, MAT.dark, s * 0.32, 0.025, 0);
        tube(g, 0.025, MAT.steel, [s * 0.32, 1.2, -0.2], [s * 0.28, 1.2, 0.22]);
      }
      pad(g, 0.36, 0.7, 0.08, 0, 1.05, -0.2);
      box(g, 0.5, 0.06, 0.25, MAT.rubber, 0, 0.36, -0.12); // foot step
      break;
    }
    case 'ab_wheel': {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 28), MAT.rubber);
      wheel.rotation.z = Math.PI / 2;
      const axle = tube(g, 0.012, MAT.chrome);
      const grips = [tube(g, 0.018, MAT.grip), tube(g, 0.018, MAT.grip)];
      g.add(wheel);
      update = (c) => {
        const m = mid(c.grip_l, c.grip_r);
        wheel.position.set(m[0], 0.09, m[2]);
        placeTube(axle, [m[0] - 0.17, 0.09, m[2]], [m[0] + 0.17, 0.09, m[2]]);
        placeTube(grips[0] as THREE.Mesh, [m[0] + 0.05, 0.09, m[2]], [m[0] + 0.16, 0.09, m[2]]);
        placeTube(grips[1] as THREE.Mesh, [m[0] - 0.05, 0.09, m[2]], [m[0] - 0.16, 0.09, m[2]]);
      };
      box(g, 0.62, 0.012, 1.85, MAT.rubber, 0, 0.006, -0.2);
      break;
    }
  }
  return { group: g, update };
}

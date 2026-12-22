import * as THREE from 'three';
import type { V3 } from '../types';

/** Shared materials: brushed steel, dark steel, black leather pads, rubber grips, iron plates. */
export const MAT = {
  steel: new THREE.MeshStandardMaterial({ color: 0x9aa1aa, metalness: 0.85, roughness: 0.32 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.7, roughness: 0.45 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.55, metalness: 0.05 }),
  grip: new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.85 }),
  plate: new THREE.MeshStandardMaterial({ color: 0x24272c, metalness: 0.45, roughness: 0.5 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 1, roughness: 0.18 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x1f2227, roughness: 0.95 }),
  accent: new THREE.MeshStandardMaterial({ color: 0xc8f25a, roughness: 0.4 }),
  cable: new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.6 }),
};

const shadow = <T extends THREE.Object3D>(o: T): T => {
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
};

/** A box centred at (x, y, z). */
export function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const m = shadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/** A padded cushion (rounded, w × h × d), centred at (x, y, z). */
export function pad(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const r = Math.min(0.03, w / 4, h / 4);
  const s = new THREE.Shape();
  const hw = w / 2 - r;
  const hh = h / 2 - r;
  s.moveTo(-hw, -h / 2);
  s.lineTo(hw, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -hh);
  s.lineTo(w / 2, hh);
  s.quadraticCurveTo(w / 2, h / 2, hw, h / 2);
  s.lineTo(-hw, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, hh);
  s.lineTo(-w / 2, -hh);
  s.quadraticCurveTo(-w / 2, -h / 2, -hw, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, d - 0.02),
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 3,
    curveSegments: 6,
  });
  g.translate(0, 0, -(d - 0.02) / 2);
  const m = shadow(new THREE.Mesh(g, MAT.leather));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

const UP = new THREE.Vector3(0, 1, 0);

/** A round tube from a to b (moveable later with `placeTube`). */
export function tube(parent: THREE.Object3D, r: number, mat: THREE.Material, a?: V3, b?: V3) {
  const m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 18), mat));
  parent.add(m);
  if (a && b) placeTube(m, a, b);
  return m;
}

export function placeTube(m: THREE.Object3D, a: V3, b: V3): void {
  const A = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(A);
  const len = Math.max(1e-4, d.length());
  m.position.copy(A).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  m.scale.set(1, len, 1);
}

/** A weight plate (disc) of radius r, thickness t, its axis along x. */
export function plateDisc(parent: THREE.Object3D, r: number, t: number): THREE.Group {
  const g = new THREE.Group();
  const disc = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 32), MAT.plate));
  disc.rotation.z = Math.PI / 2;
  const hub = shadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, t + 0.004, 16), MAT.chrome),
  );
  hub.rotation.z = Math.PI / 2;
  g.add(disc, hub);
  parent.add(g);
  return g;
}

/** A bar group lying along x: `place` centres it between two points and turns it to match. */
export function barGroup(parent: THREE.Object3D) {
  const g = new THREE.Group();
  parent.add(g);
  return {
    group: g,
    place(a: V3, b: V3) {
      const A = new THREE.Vector3(...a);
      const B = new THREE.Vector3(...b);
      g.position.copy(A).add(B).multiplyScalar(0.5);
      const dir = B.sub(A);
      if (dir.lengthSq() < 1e-8) return;
      g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
    },
  };
}

/** An Olympic barbell (2.2 m, 20 kg plates) or a shorter EZ bar, along x. */
export function barbell(parent: THREE.Object3D, ez = false) {
  const bar = barGroup(parent);
  const len = ez ? 1.25 : 2.2;
  tube(bar.group, 0.014, MAT.chrome, [-len / 2, 0, 0], [len / 2, 0, 0]);
  if (ez) {
    // The EZ bar's angled grip: a little zigzag in the middle.
    for (const s of [-1, 1]) {
      tube(bar.group, 0.0145, MAT.chrome, [s * 0.06, 0, 0], [s * 0.13, 0, 0.025]);
      tube(bar.group, 0.0145, MAT.chrome, [s * 0.13, 0, 0.025], [s * 0.2, 0, 0]);
    }
  }
  const r = ez ? 0.14 : 0.225;
  for (const s of [-1, 1]) {
    const p = plateDisc(bar.group, r, ez ? 0.03 : 0.05);
    p.position.x = s * (len / 2 - (ez ? 0.1 : 0.22));
    const collar = shadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.06, 16), MAT.steel),
    );
    collar.rotation.z = Math.PI / 2;
    collar.position.x = s * (len / 2 - (ez ? 0.15 : 0.29));
    bar.group.add(collar);
  }
  return bar;
}

/** A hex dumbbell along x (handle centred). */
export function dumbbell(parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const handle = shadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.15, 14), MAT.chrome),
  );
  handle.rotation.z = Math.PI / 2;
  g.add(handle);
  for (const s of [-1, 1]) {
    const head = shadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.09, 6), MAT.rubber),
    );
    head.rotation.z = Math.PI / 2;
    head.position.x = s * 0.12;
    g.add(head);
  }
  parent.add(g);
  return g;
}

/** A weight stack in a frame, standing at (x, z), facing +z. */
export function weightStack(parent: THREE.Object3D, x: number, z: number, h = 1.9): void {
  for (const s of [-1, 1]) box(parent, 0.05, h, 0.05, MAT.steel, x + s * 0.2, h / 2, z);
  box(parent, 0.45, 0.05, 0.08, MAT.steel, x, h, z);
  for (let i = 0; i < 12; i++) {
    box(parent, 0.32, 0.045, 0.16, i === 4 ? MAT.accent : MAT.plate, x, 0.1 + i * 0.052, z);
  }
  for (const s of [-1, 1])
    tube(parent, 0.009, MAT.chrome, [x + s * 0.08, 0.08, z], [x + s * 0.08, h - 0.05, z]);
}

/** Midpoint of two points. */
export const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

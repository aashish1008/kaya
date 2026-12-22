import * as THREE from 'three';
import { aimBone, orientBone, solveTwoBone } from './pose';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A three-bone chain along +y: root (0,0,0) → mid (0,1,0) → end (0,2,0). */
function chain() {
  const root = new THREE.Bone();
  const mid = new THREE.Bone();
  const end = new THREE.Bone();
  mid.position.set(0, 1, 0);
  end.position.set(0, 1, 0);
  root.add(mid);
  mid.add(end);
  const holder = new THREE.Group();
  holder.add(root);
  holder.updateMatrixWorld(true);
  return { root, mid, end };
}
const world = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

describe('posing maths', () => {
  it('aimBone points the bone at the direction within 1e-6', () => {
    const { root, mid } = chain();
    aimBone(root, mid, v(1, 1, 0).normalize());
    const d = world(mid).sub(world(root)).normalize();
    expect(d.distanceTo(v(1, 1, 0).normalize())).toBeLessThan(1e-6);
  });

  it('orientBone sets both the direction and the facing', () => {
    const { root, mid } = chain();
    // Rest: bone along +y, facing +z. Lie it down along -z, facing up.
    orientBone(root, mid, v(0, 0, -1), v(0, 0, 1), v(0, 1, 0));
    const d = world(mid).sub(world(root)).normalize();
    expect(d.distanceTo(v(0, 0, -1))).toBeLessThan(1e-6);
    const front = v(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
    expect(front.distanceTo(v(0, 1, 0))).toBeLessThan(1e-6);
  });

  it('solveTwoBone reaches a reachable target within 1 mm, bending toward the pole', () => {
    const a = v(0, 0, 0);
    const target = v(0.3, 0.2, 0.1);
    const elbow = solveTwoBone(a, 0.26, 0.27, target, v(0, 0, -1));
    expect(elbow.distanceTo(a)).toBeCloseTo(0.26, 6);
    expect(elbow.distanceTo(target)).toBeCloseTo(0.27, 6);
    expect(elbow.z).toBeLessThan(0.1); // bent toward -z
  });

  it('solveTwoBone straightens toward an unreachable target', () => {
    const elbow = solveTwoBone(v(0, 0, 0), 0.26, 0.27, v(2, 0, 0), v(0, 0, -1));
    expect(elbow.x).toBeGreaterThan(0.259);
    expect(Math.abs(elbow.y) + Math.abs(elbow.z)).toBeLessThan(0.02);
  });
});

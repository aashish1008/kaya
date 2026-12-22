import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Muscle } from '../../../domain/volume';
import {
  createMuscleUniforms,
  patchSkinMaterial,
  setActiveMuscles,
  type MuscleUniforms,
  type Zones,
} from './muscleShader';

/** The rigged man, loaded once and reused by every exercise view. */
export type Man = {
  root: THREE.Object3D;
  bones: Record<string, THREE.Bone>;
  /** Rest-pose local rotations, to reset before each pose. */
  rest: Record<string, THREE.Quaternion>;
  zones: Zones;
  uniforms: MuscleUniforms;
  setMuscles(primary: readonly Muscle[], secondary: readonly Muscle[]): void;
  /** 0 = start of the rep, 1 = hardest point: the glow brightens. */
  setSqueeze(k: number): void;
};

const base = () => import.meta.env.BASE_URL;
let loading: Promise<Man> | null = null;

export function loadMan(): Promise<Man> {
  loading ??= (async () => {
    const draco = new DRACOLoader().setDecoderPath(`${base()}draco/`);
    const loader = new GLTFLoader().setDRACOLoader(draco);
    const [gltf, zones] = await Promise.all([
      loader.loadAsync(`${base()}models/man.glb`),
      fetch(`${base()}models/man.zones.json`).then((r) => r.json() as Promise<Zones>),
    ]);
    draco.dispose();
    const uniforms = createMuscleUniforms();
    const bones: Record<string, THREE.Bone> = {};
    gltf.scene.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // skinned: the bind-pose bounds do not follow the pose
      for (const m of [mesh.material].flat() as THREE.MeshStandardMaterial[]) {
        if (m.transparent || /hair|brow|lash|eye|short02/i.test(`${m.name} ${mesh.name}`)) {
          m.transparent = false;
          m.alphaTest = 0.45;
          m.side = THREE.DoubleSide;
          m.depthWrite = true;
        }
      }
      const g = mesh.geometry;
      if (g.attributes.color && g.attributes.color_1) {
        g.setAttribute('kz', g.attributes.color);
        g.setAttribute('kr', g.attributes.color_1);
        for (const m of [mesh.material].flat()) patchSkinMaterial(m, uniforms);
      }
    });
    const rest = Object.fromEntries(
      Object.entries(bones).map(([n, b]) => [n, b.quaternion.clone()]),
    );
    return {
      root: gltf.scene,
      bones,
      rest,
      zones,
      uniforms,
      setMuscles: (primary, secondary) => setActiveMuscles(uniforms, zones, primary, secondary),
      setSqueeze: (k) => {
        uniforms.uSqueeze.value = k;
      },
    };
  })();
  loading.catch(() => {
    loading = null; // allow a retry
  });
  return loading;
}

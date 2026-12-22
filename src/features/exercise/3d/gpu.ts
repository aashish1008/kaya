import * as THREE from 'three';

const TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
] as const;

/**
 * Free the GPU copies of everything under `root` (geometry buffers, shader programs, textures).
 * The data itself stays, so the cached man and shared materials upload again in the next view.
 * Without this, each closed view keeps its WebGL context and textures alive on the iPhone.
 */
export function releaseGpu(root: THREE.Object3D): void {
  const seen = new Set<object>();
  const once = (x: { dispose(): void } | null | undefined) => {
    if (!x || seen.has(x)) return;
    seen.add(x);
    x.dispose();
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    once(mesh.geometry);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const textured = m as THREE.Material &
        Partial<Record<(typeof TEXTURE_KEYS)[number], THREE.Texture | null>>;
      for (const k of TEXTURE_KEYS) once(textured[k]);
      once(m);
    }
  });
}

let webgl: boolean | null = null;

/** Whether WebGL 2 works here. Checked once; the test context is released straight away. */
export function webglAvailable(): boolean {
  if (webgl !== null) return webgl;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    webgl = Boolean(gl);
  } catch {
    webgl = false;
  }
  return webgl;
}

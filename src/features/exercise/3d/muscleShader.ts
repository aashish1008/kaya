import * as THREE from 'three';
import type { Muscle } from '../../../domain/volume';
import { colors } from '../../../theme/colors';

/** Muscle outlines from `man.zones.json` (front view, metres, x = |x|, z up). */
export type Zones = {
  version: 1;
  regions: Record<Muscle, { facing: Facing; polys: [number, number][][] }>;
};
export type Facing = 'front' | 'back' | 'lateral' | 'any';

const MAX_REGIONS = 8;
const MAX_POINTS = 96;
const FACING: Record<Facing, number> = { front: 0, back: 1, lateral: 2, any: 3 };

export type MuscleUniforms = {
  uPts: { value: THREE.Vector2[] };
  uReg: { value: THREE.Vector4[] };
  uRegCount: { value: number };
  uSqueeze: { value: number };
  uMain: { value: THREE.Color };
  uHelp: { value: THREE.Color };
};

export function createMuscleUniforms(): MuscleUniforms {
  return {
    uPts: { value: Array.from({ length: MAX_POINTS }, () => new THREE.Vector2()) },
    uReg: { value: Array.from({ length: MAX_REGIONS }, () => new THREE.Vector4()) },
    uRegCount: { value: 0 },
    uSqueeze: { value: 0 },
    // Same colours as the legend dots (tokens), converted to linear for the shader.
    uMain: { value: new THREE.Color(colors.muscleMain) },
    uHelp: { value: new THREE.Color(colors.muscleHelp) },
  };
}

/**
 * Load the outlines of the worked muscles into the uniforms: main muscles at weight 1 (red),
 * helpers at 0.5 (orange). Only the active regions are sent, so the shader stays cheap.
 */
export function setActiveMuscles(
  u: MuscleUniforms,
  zones: Zones,
  primary: readonly Muscle[],
  secondary: readonly Muscle[],
): void {
  let r = 0;
  let p = 0;
  const add = (m: Muscle, weight: number) => {
    const region = zones.regions[m];
    if (!region) return;
    for (const poly of region.polys) {
      if (r >= MAX_REGIONS || p + poly.length > MAX_POINTS) return;
      u.uReg.value[r]?.set(p, poly.length, FACING[region.facing], weight);
      for (const [x, z] of poly) u.uPts.value[p++]?.set(x, z);
      r++;
    }
  };
  for (const m of primary) add(m, 1);
  for (const m of secondary) if (!primary.includes(m)) add(m, 0.5);
  u.uRegCount.value = r;
}

const FRAGMENT_HEAD = /* glsl */ `
uniform vec2 uPts[${MAX_POINTS}];
uniform vec4 uReg[${MAX_REGIONS}];
uniform int uRegCount;
uniform float uSqueeze;
uniform vec3 uMain;
uniform vec3 uHelp;
varying vec4 vKz;
varying vec3 vRest;
float kSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
// Inside the outline (even-odd), with a 6 mm soft edge.
float kRegion(vec2 p, int start, int count) {
  bool inside = false;
  float d = 9.0;
  for (int i = 0; i < ${MAX_POINTS}; i++) {
    if (i >= count) break;
    vec2 a = uPts[start + i];
    vec2 b = uPts[start + (i + 1 == count ? 0 : i + 1)];
    if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    d = min(d, kSeg(p, a, b));
  }
  return inside ? smoothstep(0.0, 0.006, d) : 0.0;
}
`;

/** Patch a skin material: gym shorts, and the worked muscles glowing (red main, orange helpers). */
export function patchSkinMaterial(material: THREE.Material, u: MuscleUniforms): void {
  const m = material as THREE.MeshStandardMaterial;
  m.vertexColors = false; // the colour attributes drive the glow, never tint the skin
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 kz;\nattribute vec4 kr;\nvarying vec4 vKz;\nvarying vec3 vRest;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKz = kz;\nvRest = kr.xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAGMENT_HEAD)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.03, 0.07), smoothstep(0.2, 0.8, vKz.a) * 0.92);
        vec2 kp = vec2(abs(vRest.x * 2.0 - 1.0), vRest.y * 2.0);
        float kMain = 0.0;
        float kHelp = 0.0;
        for (int r = 0; r < ${MAX_REGIONS}; r++) {
          if (r >= uRegCount) break;
          vec4 g = uReg[r];
          float facing = g.z < 0.5 ? vKz.r : g.z < 1.5 ? vKz.g : g.z < 2.5 ? vKz.b : 1.0;
          float k = kRegion(kp, int(g.x), int(g.y)) * facing;
          if (g.w > 0.75) kMain = max(kMain, k); else kHelp = max(kHelp, k);
        }
        float glow = 0.55 + 0.45 * uSqueeze;
        diffuseColor.rgb = mix(diffuseColor.rgb, uHelp, clamp(kHelp * glow, 0.0, 0.9));
        diffuseColor.rgb = mix(diffuseColor.rgb, uMain, clamp(kMain * glow, 0.0, 0.95));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.6, 0.04, 0.02) * kMain * (0.3 + 0.3 * uSqueeze);',
      );
  };
  m.needsUpdate = true;
}

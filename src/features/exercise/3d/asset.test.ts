/// <reference types="node" />
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { MUSCLE_ORDER } from '../../plan/labels';

const dir = resolve(__dirname, '../../../../public/models');

describe('3D man asset (v0.5.2)', () => {
  it('man.glb exists and is at most 3 MB', () => {
    expect(statSync(resolve(dir, 'man.glb')).size).toBeLessThanOrEqual(3 * 1024 * 1024);
  });

  it('the body carries the facing (COLOR_0) and rest position (COLOR_1) attributes', () => {
    const glb = readFileSync(resolve(dir, 'man.glb'));
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as {
      meshes: { primitives: { attributes: Record<string, number> }[] }[];
      accessors: { type: string }[];
    };
    const attrs = json.meshes.find((m) => m.primitives[0]?.attributes.COLOR_1 != null)
      ?.primitives[0]?.attributes;
    expect(attrs).toBeDefined();
    expect(json.accessors[attrs?.COLOR_0 ?? -1]?.type).toBe('VEC4');
    expect(json.accessors[attrs?.COLOR_1 ?? -1]?.type).toBe('VEC4');
  });

  it('zones.json has all 13 muscles, each with a polygon of at least 3 points', () => {
    const zones = JSON.parse(readFileSync(resolve(dir, 'man.zones.json'), 'utf8')) as {
      version: number;
      regions: Record<string, { facing: string; polys: [number, number][][] }>;
    };
    expect(zones.version).toBe(1);
    expect(Object.keys(zones.regions).sort()).toEqual([...MUSCLE_ORDER].sort());
    for (const r of Object.values(zones.regions)) {
      expect(['front', 'back', 'lateral', 'any']).toContain(r.facing);
      expect(r.polys.length).toBeGreaterThan(0);
      for (const p of r.polys) expect(p.length).toBeGreaterThanOrEqual(3);
    }
  });
});

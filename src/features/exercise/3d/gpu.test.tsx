import * as THREE from 'three';
import { releaseGpu, webglAvailable } from './gpu';

describe('GPU memory', () => {
  it('releaseGpu frees geometry, materials and textures but keeps the data for the next view', () => {
    const tex = new THREE.Texture();
    const mat = new THREE.MeshStandardMaterial({ map: tex });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geo, [mat, mat]));
    const freed: string[] = [];
    geo.addEventListener('dispose', () => freed.push('geometry'));
    mat.addEventListener('dispose', () => freed.push('material'));
    tex.addEventListener('dispose', () => freed.push('texture'));

    releaseGpu(root);

    expect(freed).toEqual(expect.arrayContaining(['geometry', 'material', 'texture']));
    expect(new Set(freed).size).toBe(3);
    expect(geo.getAttribute('position').count).toBeGreaterThan(0);
  });

  it('checks for WebGL only once', () => {
    const spy = vi.spyOn(document, 'createElement');
    webglAvailable();
    webglAvailable();
    expect(spy.mock.calls.filter(([tag]) => tag === 'canvas').length).toBeLessThanOrEqual(1);
    spy.mockRestore();
  });
});

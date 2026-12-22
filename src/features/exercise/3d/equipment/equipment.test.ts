import * as THREE from 'three';
import type { Contacts, EquipmentSpec } from '../types';
import { buildEquipment } from './index';

const ALL: EquipmentSpec[] = [
  { kind: 'mat' },
  { kind: 'bench', angle: 0 },
  { kind: 'bench', angle: 35 },
  { kind: 'bench', angle: 80 },
  { kind: 'rack', z: -0.2, pins: 0.6, hooks: 1.05 },
  { kind: 'barbell' },
  { kind: 'barbell', ez: true },
  { kind: 'dumbbells', hold: 'both' },
  { kind: 'dumbbells', hold: 'r' },
  { kind: 'dumbbells', hold: 'goblet' },
  { kind: 'smith' },
  { kind: 'cable', pulley: [0, 2.0, 0.6], attach: 'rope', hand: 'both' },
  { kind: 'cable', pulley: [0.6, 0.2, 0], attach: 'handle', hand: 'l' },
  { kind: 'pec_deck' },
  { kind: 'pec_deck', reverse: true },
  { kind: 'press_machine', angle: 0 },
  { kind: 'press_machine', angle: 80 },
  { kind: 'lat_pulldown' },
  { kind: 'seated_row' },
  { kind: 'chest_row' },
  { kind: 'leg_press' },
  { kind: 'leg_extension' },
  { kind: 'leg_curl' },
  { kind: 'calf_raise' },
  { kind: 'pullup_bar' },
  { kind: 'pullup_bar', assisted: true },
  { kind: 'dip_bars' },
  { kind: 'dip_bars', assisted: true },
  { kind: 'captains_chair' },
  { kind: 'ab_wheel' },
];

const at = (x: number, y: number, z: number): [number, number, number] => [x, y, z];
const contacts: Contacts = {
  hand_l: at(0.3, 1.1, 0.3),
  hand_r: at(-0.3, 1.1, 0.3),
  grip_l: at(0.3, 1.1, 0.38),
  grip_r: at(-0.3, 1.1, 0.38),
  foot_l: at(0.12, 0.08, 0.3),
  foot_r: at(-0.12, 0.08, 0.3),
  knee_l: at(0.15, 0.5, 0.35),
  knee_r: at(-0.15, 0.5, 0.35),
  shoulder_l: at(0.2, 1.3, 0),
  shoulder_r: at(-0.2, 1.3, 0),
  hip: at(0, 0.6, 0),
};

describe('gym equipment', () => {
  it.each(ALL.map((s) => [JSON.stringify(s), s] as const))(
    '%s builds, follows the body and fits a 2.4 × 2.6 × 2.4 m space',
    (_, spec) => {
      const eq = buildEquipment([spec]);
      eq.update(contacts);
      eq.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(eq.group);
      expect(box.isEmpty()).toBe(false);
      const size = box.getSize(new THREE.Vector3());
      expect(size.x).toBeLessThanOrEqual(2.4);
      expect(size.y).toBeLessThanOrEqual(2.6);
      expect(size.z).toBeLessThanOrEqual(2.4);
      expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
    },
  );
});

import * as THREE from 'three';
import type { Contacts, EquipmentSpec } from '../types';
import { buildPiece } from './gym';

/** Built equipment: one group in the scene; `update` moves the parts to the body each frame. */
export type Equipment = { group: THREE.Group; update(contacts: Contacts): void };

export function buildEquipment(specs: readonly EquipmentSpec[]): Equipment {
  const group = new THREE.Group();
  const pieces = specs.map(buildPiece);
  for (const p of pieces) group.add(p.group);
  return { group, update: (c) => pieces.forEach((p) => p.update(c)) };
}

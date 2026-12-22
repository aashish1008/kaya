import * as THREE from 'three';
import type { Contacts, EquipmentId } from '../types';

/** A built piece of equipment: a group in the scene; `update` moves its parts to the hands and feet. */
export type Equipment = { group: THREE.Group; update(contacts: Contacts): void };

type Builder = () => Equipment;
const BUILDERS: Partial<Record<EquipmentId, Builder>> = {};

/** Register a builder (each equipment module registers its own). */
export function registerEquipment(id: EquipmentId, build: Builder): void {
  BUILDERS[id] = build;
}

export function buildEquipment(id: EquipmentId): Equipment {
  const build = BUILDERS[id];
  return build ? build() : { group: new THREE.Group(), update: () => {} };
}

export function hasEquipment(id: EquipmentId): boolean {
  return id === 'none' || BUILDERS[id] != null;
}

import { nowMs, timeZone } from '../../lib/clock';
import type { LocalDate } from '../../domain/localDate';
import { newId, type KayaDB } from '../db';
import type { Measurement, Photo, StepsLog, SupplementEvent, WeightLog } from '../schema';
import { alive, putRow, softDelete } from './base';

/** One weigh-in per date: a second weigh-in the same day replaces the first (and restores a deleted one). */
export async function saveWeight(
  db: KayaDB,
  date: LocalDate,
  weightKg: number,
): Promise<WeightLog> {
  const existing = await db.weight_log.where('date').equals(date).first();
  return putRow(db, 'weight_log', {
    id: existing?.id ?? newId(),
    date,
    weight_kg: weightKg,
    logged_at: nowMs(),
    tz: timeZone(),
    deleted_at: null,
  });
}

export function deleteWeight(db: KayaDB, id: string) {
  return softDelete(db, 'weight_log', id);
}

export async function weights(db: KayaDB): Promise<WeightLog[]> {
  return (await db.weight_log.orderBy('date').toArray()).filter(alive);
}

export type MeasurementInput = Omit<Measurement, 'id' | 'tz' | 'deleted_at'>;

export async function saveMeasurement(db: KayaDB, input: MeasurementInput): Promise<Measurement> {
  return putRow(db, 'measurement', { ...input, id: newId(), tz: timeZone(), deleted_at: null });
}

export function deleteMeasurement(db: KayaDB, id: string) {
  return softDelete(db, 'measurement', id);
}

export async function measurements(db: KayaDB): Promise<Measurement[]> {
  return (await db.measurement.orderBy('date').toArray()).filter(alive);
}

export async function savePhoto(
  db: KayaDB,
  input: Omit<Photo, 'id' | 'deleted_at' | 'mime'>,
): Promise<Photo> {
  return putRow(db, 'photo', { ...input, id: newId(), mime: 'image/jpeg', deleted_at: null });
}

export function deletePhoto(db: KayaDB, id: string) {
  return softDelete(db, 'photo', id);
}

export async function photos(db: KayaDB): Promise<Photo[]> {
  return (await db.photo.orderBy('date').toArray()).filter(alive);
}

/** One steps entry per date (manual in this edition). */
export async function saveSteps(db: KayaDB, date: LocalDate, steps: number): Promise<StepsLog> {
  const existing = await db.steps_log.where('date').equals(date).first();
  return putRow(db, 'steps_log', { id: existing?.id ?? newId(), date, steps, source: 'manual' });
}

export async function stepsBetween(
  db: KayaDB,
  from: LocalDate,
  to: LocalDate,
): Promise<StepsLog[]> {
  return db.steps_log.where('date').between(from, to, true, true).toArray();
}

export async function addSupplementEvent(
  db: KayaDB,
  input: Omit<SupplementEvent, 'id'>,
): Promise<SupplementEvent> {
  return putRow(db, 'supplement_event', { ...input, id: newId() });
}

export async function supplementEvents(db: KayaDB): Promise<SupplementEvent[]> {
  return db.supplement_event.orderBy('date').toArray();
}

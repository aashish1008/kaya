import { afterEach, beforeEach } from 'vitest';
import { fixedClock, resetClock, setClock } from '../lib/clock';
import { KayaDB, type SchemaVersion } from './db';

/** Test-only: a fresh in-memory database per test, with the clock fixed at Mon 21/12/2026 07:00 IST. */
export function setupTestDb(versions?: readonly SchemaVersion[]): () => KayaDB {
  let db: KayaDB;
  beforeEach(async () => {
    setClock(fixedClock('2026-12-21T07:00', 'Asia/Kolkata'));
    db = new KayaDB(`test-${crypto.randomUUID()}`, versions);
    await db.open();
  });
  afterEach(async () => {
    resetClock();
    await db.delete();
  });
  return () => db;
}

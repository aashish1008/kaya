import type { Table } from 'dexie';
import { nowMs } from '../../lib/clock';
import type { KayaDB } from '../db';
import { validate, type Row, type SoftDeleteTable, type TableName } from '../schema';

/** Validate, then write one row in its own transaction (write-through: called on every tap). */
export async function putRow<T extends TableName>(
  db: KayaDB,
  table: T,
  row: unknown,
): Promise<Row<T>> {
  const valid = validate(table, row);
  await tableOf(db, table).put(valid);
  return valid;
}

export function tableOf<T extends TableName>(db: KayaDB, table: T): Table<Row<T>, string> {
  return db.table(table) as Table<Row<T>, string>;
}

export const UNDO_MS = 5000;
export const PURGE_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Soft delete (RELIABILITY §2): set deleted_at. The UI offers Undo for 5 s via the
 * returned `undo`; the row stays restorable until purged after 30 days.
 */
export async function softDelete(
  db: KayaDB,
  table: SoftDeleteTable,
  id: string,
): Promise<{ undo: () => Promise<void> }> {
  const t = db.table(table);
  await t.update(id, { deleted_at: nowMs() });
  return { undo: () => restore(db, table, id) };
}

export async function restore(db: KayaDB, table: SoftDeleteTable, id: string): Promise<void> {
  await db.table(table).update(id, { deleted_at: null });
}

/** Permanently remove rows soft-deleted more than 30 days ago. Returns how many. */
export async function purgeDeleted(db: KayaDB, now = nowMs()): Promise<number> {
  const cutoff = now - PURGE_AFTER_MS;
  const tables = ['set_log', 'food_log', 'measurement', 'weight_log', 'photo'] as const;
  let removed = 0;
  await db.transaction(
    'rw',
    tables.map((t) => db.table(t)),
    async () => {
      for (const t of tables) {
        removed += await db
          .table(t)
          .filter(
            (r: { deleted_at: number | null }) => r.deleted_at != null && r.deleted_at < cutoff,
          )
          .delete();
      }
    },
  );
  return removed;
}

/** Rows that are not soft-deleted. */
export const alive = <R extends { deleted_at: number | null }>(r: R): boolean =>
  r.deleted_at == null;

import { nowMs } from '../../lib/clock';
import { newId, type KayaDB } from '../db';
import type { Diagnostic } from '../schema';

export type MetaKey =
  | 'seed_version'
  | 'last_backup_at'
  | 'storage_persisted'
  | 'last_purge_at'
  | 'onboarding_draft'
  | 'units'
  | 'rest_timer'
  | 'session_state'
  | 'session_minutes'
  /** §14 form self-check ticked for the current level. */
  | 'form_checked'
  /** The missed check-in date that already opened by itself once. */
  | 'checkin_opened_for';

export async function getMeta<T = unknown>(db: KayaDB, key: MetaKey): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(db: KayaDB, key: MetaKey, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

export async function deleteMeta(db: KayaDB, key: MetaKey): Promise<void> {
  await db.meta.delete(key);
}

export const DIAGNOSTICS_KEPT = 200;

/**
 * Local error log (RELIABILITY §4): keeps the last 200 entries. Never throws — logging an
 * error must not cause another one.
 */
export async function logDiagnostic(
  db: KayaDB,
  error: unknown,
  context: Record<string, unknown> = {},
  level: Diagnostic['level'] = 'error',
): Promise<void> {
  try {
    const err = error instanceof Error ? error : new Error(String(error));
    await db.transaction('rw', db.diagnostics, async () => {
      await db.diagnostics.add({
        id: newId(),
        at: nowMs(),
        level,
        message: err.message.slice(0, 2000),
        stack: err.stack?.slice(0, 8000) ?? null,
        context,
      });
      const count = await db.diagnostics.count();
      if (count > DIAGNOSTICS_KEPT) {
        const oldest = await db.diagnostics
          .orderBy('at')
          .limit(count - DIAGNOSTICS_KEPT)
          .primaryKeys();
        await db.diagnostics.bulkDelete(oldest);
      }
    });
  } catch {
    // Storage unavailable: nothing more we can do.
  }
}

export async function listDiagnostics(db: KayaDB): Promise<Diagnostic[]> {
  return db.diagnostics.orderBy('at').reverse().toArray();
}

import { nowMs } from '../../lib/clock';
import { SCHEMA_VERSION, type KayaDB } from '../db';
import { logDiagnostic } from '../repos/meta';
import { seedDatabase } from '../seed';
import {
  NOT_EXPORTED,
  TABLES,
  validate,
  ValidationError,
  type Photo,
  type TableName,
} from '../schema';
import { fail, ok, type Result } from '../../domain/result';

export const EXPORT_APP = 'kaya';

export type ExportFile = {
  app: typeof EXPORT_APP;
  version: number;
  exported_at: number;
  tables: Partial<Record<TableName, unknown[]>>;
};

export const EXPORTED_TABLES = (Object.keys(TABLES) as TableName[]).filter(
  (t) => !NOT_EXPORTED.includes(t),
);

/** Every exported table in one read transaction (a consistent copy). Photo bytes go in the photo zip. */
export async function exportAll(db: KayaDB): Promise<ExportFile> {
  const tables: ExportFile['tables'] = {};
  await db.transaction(
    'r',
    EXPORTED_TABLES.map((t) => db.table(t)),
    async () => {
      for (const t of EXPORTED_TABLES) {
        const rows = await db.table(t).toArray();
        tables[t] = t === 'photo' ? rows.map((r: Photo) => ({ ...r, bytes: null })) : rows;
      }
    },
  );
  return { app: EXPORT_APP, version: SCHEMA_VERSION, exported_at: nowMs(), tables };
}

export function exportToJson(file: ExportFile): string {
  return JSON.stringify(file);
}

export type ParsedImport = {
  file: ExportFile;
  rows: Partial<Record<TableName, unknown[]>>;
  counts: Record<string, number>;
};

const MAX_ISSUES = 20;

/**
 * Check a backup before touching the database (RELIABILITY §2): app name, schema version,
 * known tables, and every row against its schema. Returns all problems (up to 20).
 */
export function parseImport(text: string): Result<ParsedImport> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('This file is not a Kaya backup (not valid JSON).');
  }
  if (typeof raw !== 'object' || raw == null || (raw as { app?: unknown }).app !== EXPORT_APP) {
    return fail('This file is not a Kaya backup.');
  }
  const file = raw as ExportFile;
  if (!Number.isInteger(file.version) || file.version < 1)
    return fail('The backup has no valid version.');
  if (file.version > SCHEMA_VERSION) {
    return fail(
      'This backup was made by a newer version of Kaya. Update the app, then import again.',
    );
  }
  if (typeof file.tables !== 'object' || file.tables == null)
    return fail('The backup has no tables.');
  upgradeOldRows(file);

  const issues: string[] = [];
  const rows: ParsedImport['rows'] = {};
  const counts: Record<string, number> = {};
  for (const [name, list] of Object.entries(file.tables)) {
    if (!EXPORTED_TABLES.includes(name as TableName)) {
      issues.push(`Unknown table "${name}"`);
      continue;
    }
    if (!Array.isArray(list)) {
      issues.push(`Table "${name}" is not a list`);
      continue;
    }
    const table = name as TableName;
    const valid: unknown[] = [];
    list.forEach((row, i) => {
      try {
        valid.push(validate(table, row));
      } catch (e) {
        if (issues.length < MAX_ISSUES) {
          issues.push(
            `${name} row ${i + 1}: ${e instanceof ValidationError ? e.issues.join(', ') : String(e)}`,
          );
        }
      }
    });
    rows[table] = valid;
    counts[table] = list.length;
  }
  if (issues.length) return fail(`Nothing was imported. Problems found:\n${issues.join('\n')}`);
  return ok({ file, rows, counts });
}

/**
 * Replace all user data with the backup in one transaction: either everything is restored
 * or nothing changes. Photo bytes already on the phone are kept for photos in the backup
 * (the JSON holds photo rows only; bytes come from the photo zip).
 */
export async function importAll(db: KayaDB, parsed: ParsedImport): Promise<void> {
  await db.transaction(
    'rw',
    EXPORTED_TABLES.map((t) => db.table(t)),
    async () => {
      const existingBytes = new Map((await db.photo.toArray()).map((p) => [p.id, p.bytes]));
      for (const t of EXPORTED_TABLES) {
        await db.table(t).clear();
        const rows = parsed.rows[t] ?? [];
        const toWrite =
          t === 'photo'
            ? (rows as Photo[]).map((p) => ({
                ...p,
                bytes: p.bytes ?? existingBytes.get(p.id) ?? null,
              }))
            : rows;
        if (toWrite.length) await db.table(t).bulkPut(toWrite);
      }
    },
  );
}

/**
 * Restore a backup, then bring its seed data (exercises, programs, foods) up to this version
 * at once, so an older backup never shows old food names until the next launch. A seed
 * failure is logged, not thrown: the restore itself has already succeeded.
 */
export async function restoreBackup(db: KayaDB, parsed: ParsedImport): Promise<void> {
  await importAll(db, parsed);
  try {
    await seedDatabase(db);
  } catch (e) {
    void logDiagnostic(db, e, { screen: 'import', step: 'seed' });
  }
}

/** Bring rows from older backup versions up to the current schema before validation. */
function upgradeOldRows(file: ExportFile): void {
  if (file.version < 2) {
    // v2 added workout_session.feel.
    const sessions = file.tables.workout_session;
    if (Array.isArray(sessions)) {
      file.tables.workout_session = sessions.map((s) =>
        typeof s === 'object' && s != null && !('feel' in s) ? { ...s, feel: null } : s,
      );
    }
  }
}

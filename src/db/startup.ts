import { nowMs } from '../lib/clock';
import type { KayaDB } from './db';
import { purgeDeleted } from './repos/base';
import { getMeta, logDiagnostic, setMeta } from './repos/meta';
import { seedDatabase, type SeedResult } from './seed';

export type StartupResult = {
  opened: boolean;
  seed: SeedResult | 'failed' | 'skipped';
  purged: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Run on every launch. Startup must succeed even if seeding fails (RELIABILITY §4):
 * each step is logged to diagnostics and the app carries on.
 */
export async function initDatabase(
  db: KayaDB,
  deps: { seed: (db: KayaDB) => Promise<SeedResult> } = { seed: seedDatabase },
): Promise<StartupResult> {
  try {
    await db.open();
  } catch (e) {
    // Nothing can be stored; the UI shows an error screen with "Export my data" (Phase 8).
    console.error('Kaya: database failed to open', e);
    return { opened: false, seed: 'skipped', purged: 0 };
  }

  let seed: StartupResult['seed'];
  try {
    seed = await deps.seed(db);
  } catch (e) {
    seed = 'failed';
    await logDiagnostic(db, e, { step: 'seed' });
  }

  let purged = 0;
  try {
    const last = (await getMeta<number>(db, 'last_purge_at')) ?? 0;
    if (nowMs() - last > DAY_MS) {
      purged = await purgeDeleted(db);
      await setMeta(db, 'last_purge_at', nowMs());
    }
  } catch (e) {
    await logDiagnostic(db, e, { step: 'purge' });
  }

  return { opened: true, seed, purged };
}

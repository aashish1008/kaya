import { nowMs, today } from '../../lib/clock';
import type { KayaDB } from '../db';
import { listDiagnostics } from '../repos/meta';

/**
 * Settings → Send diagnostics (RELIABILITY §4): the local error log as a file for the share
 * sheet. Holds only the errors (message, stack, screen) and app/browser versions; no tables.
 */
export async function diagnosticsFile(db: KayaDB): Promise<File> {
  const entries = await listDiagnostics(db);
  const body = {
    app: 'kaya',
    version: __APP_VERSION__,
    exported_at: nowMs(),
    user_agent: navigator.userAgent,
    entries,
  };
  return new File([JSON.stringify(body, null, 2)], `kaya-diagnostics-${today()}.json`, {
    type: 'application/json',
  });
}

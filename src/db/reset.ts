import type { KayaDB } from './db';
import { initDatabase } from './startup';

/** Must be typed exactly to confirm (the reset can't be undone without a backup). */
export const RESET_CONFIRM_WORD = 'RESET';

/**
 * Reset app: delete every table (profile, targets, logs, photos, settings, draft), clear
 * Kaya's UI flags, then reopen and reload the exercise and food lists. The next screen is
 * the welcome step of onboarding.
 */
export async function resetApp(
  db: KayaDB,
  storage: Pick<Storage, 'length' | 'key' | 'removeItem'> | undefined = safeStorage(),
): Promise<void> {
  db.close();
  await db.delete();
  if (storage) {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k?.startsWith('kaya.')) keys.push(k);
    }
    keys.forEach((k) => storage.removeItem(k));
  }
  await db.open();
  await initDatabase(db);
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

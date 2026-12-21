import type { StoragePersistence } from '../stores/pwaStore';

type StorageManagerLike = Pick<StorageManager, 'persist' | 'persisted'>;

/**
 * Ask the browser to keep IndexedDB data instead of evicting it under storage
 * pressure. Safe to call on every launch: if persistence was already granted
 * (e.g. on first launch) it returns that without asking again.
 * Never throws; startup must succeed either way (RELIABILITY.md §4).
 */
export async function requestPersistentStorage(
  storage: StorageManagerLike | undefined = globalThis.navigator?.storage,
): Promise<StoragePersistence> {
  if (!storage || typeof storage.persist !== 'function') return 'unsupported';
  try {
    if (typeof storage.persisted === 'function' && (await storage.persisted())) {
      return 'persisted';
    }
    return (await storage.persist()) ? 'persisted' : 'best-effort';
  } catch {
    return 'best-effort';
  }
}

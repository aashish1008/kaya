import { create } from 'zustand';

export type StoragePersistence = 'unknown' | 'persisted' | 'best-effort' | 'unsupported';

type PwaState = {
  /** Result of navigator.storage.persist(), shown in Settings → Storage. */
  storagePersistence: StoragePersistence;
  setStoragePersistence: (value: StoragePersistence) => void;
};

/** UI-only state about the PWA shell. No user data lives here. */
export const usePwaStore = create<PwaState>()((set) => ({
  storagePersistence: 'unknown',
  setStoragePersistence: (storagePersistence) => set({ storagePersistence }),
}));

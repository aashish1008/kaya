import { createContext, useContext, type ReactNode } from 'react';
import { getDb, type KayaDB } from './db';

const DbContext = createContext<KayaDB | null>(null);

/** Screens read the database from context, so tests can pass their own. */
export function DbProvider({ db, children }: { db: KayaDB; children: ReactNode }) {
  return <DbContext.Provider value={db}>{children}</DbContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDb(): KayaDB {
  return useContext(DbContext) ?? getDb();
}

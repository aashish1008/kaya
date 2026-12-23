import { useEffect, useState } from 'react';
import { RouterProvider, createBrowserRouter } from 'react-router';
import { routes } from './routes';
import { InstallGuide } from '../pwa/InstallGuide';
import { UpdatePrompt } from '../pwa/UpdatePrompt';
import { requestPersistentStorage } from '../lib/persistentStorage';
import { usePwaStore } from '../stores/pwaStore';
import { getDb } from '../db/db';
import { initDatabase } from '../db/startup';
import { setMeta } from '../db/repos/meta';
import { StorageError } from './StorageError';

// import.meta.env.BASE_URL is '/kaya/'; the router wants it without the trailing slash.
const router = createBrowserRouter(routes, {
  basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
});

export function App() {
  const setStoragePersistence = usePwaStore((s) => s.setStoragePersistence);
  const [storageFailed, setStorageFailed] = useState(false);

  useEffect(() => {
    const db = getDb();
    void initDatabase(db).then(async (startup) => {
      if (!startup.opened) {
        setStorageFailed(true);
        return;
      }
      const persistence = await requestPersistentStorage();
      setStoragePersistence(persistence);
      await setMeta(db, 'storage_persisted', persistence).catch(() => {});
    });
  }, [setStoragePersistence]);

  if (storageFailed) return <StorageError onRetry={() => window.location.reload()} />;

  return (
    <>
      <RouterProvider router={router} />
      <UpdatePrompt />
      <InstallGuide />
    </>
  );
}

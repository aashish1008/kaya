import { useLiveQuery } from 'dexie-react-hooks';
import { Navigate, Outlet } from 'react-router';
import { TabBar } from '../components/TabBar';
import { Toast } from '../components/Toast';
import { useDb } from '../db/DbContext';
import { getProfile } from '../db/repos/profile';
import './AppLayout.css';

export function AppLayout() {
  const db = useDb();
  const profile = useLiveQuery(async () => (await getProfile(db)) ?? null, [db], 'loading');

  if (profile === 'loading') return null;
  if (profile === null) return <Navigate to="/onboarding" replace />;

  return (
    <div className="app-shell">
      <main className="app-main">
        <Outlet />
      </main>
      <Toast />
      <TabBar />
    </div>
  );
}

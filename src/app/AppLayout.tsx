import { useLiveQuery } from 'dexie-react-hooks';
import { Navigate, Outlet, useLocation } from 'react-router';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { areaOf } from './areaOf';
import { TabBar } from '../components/TabBar';
import { Toast } from '../components/Toast';
import { useDb } from '../db/DbContext';
import { getProfile } from '../db/repos/profile';
import './AppLayout.css';

export function AppLayout() {
  const db = useDb();
  const { pathname } = useLocation();
  const profile = useLiveQuery(async () => (await getProfile(db)) ?? null, [db], 'loading');

  if (profile === 'loading') return null;
  if (profile === null) return <Navigate to="/onboarding" replace />;

  return (
    <div className="app-shell">
      <main className="app-main">
        <ErrorBoundary area={areaOf(pathname)} resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <Toast />
      <TabBar />
    </div>
  );
}

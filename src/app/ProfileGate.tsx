import { useLiveQuery } from 'dexie-react-hooks';
import { Navigate, Outlet, useLocation } from 'react-router';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Toast } from '../components/Toast';
import { useDb } from '../db/DbContext';
import { getProfile } from '../db/repos/profile';

/** Full-screen pages (no tab bar) that still need a profile: workout, day detail, exercise… */
export function ProfileGate() {
  const db = useDb();
  const { pathname } = useLocation();
  const profile = useLiveQuery(async () => (await getProfile(db)) ?? null, [db], 'loading');
  if (profile === 'loading') return null;
  if (profile === null) return <Navigate to="/onboarding" replace />;
  return (
    <>
      <ErrorBoundary area="this screen" resetKey={pathname}>
        <Outlet />
      </ErrorBoundary>
      {/* Undo and "Couldn't save" must show on full-screen pages too. */}
      <Toast />
    </>
  );
}

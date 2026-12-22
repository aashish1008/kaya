import { useLiveQuery } from 'dexie-react-hooks';
import { Navigate, Outlet } from 'react-router';
import { useDb } from '../db/DbContext';
import { getProfile } from '../db/repos/profile';

/** Full-screen pages (no tab bar) that still need a profile: workout, day detail, exercise… */
export function ProfileGate() {
  const db = useDb();
  const profile = useLiveQuery(async () => (await getProfile(db)) ?? null, [db], 'loading');
  if (profile === 'loading') return null;
  if (profile === null) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

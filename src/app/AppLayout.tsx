import { Outlet } from 'react-router';
import { TabBar } from '../components/TabBar';
import './AppLayout.css';

export function AppLayout() {
  return (
    <div className="app-shell">
      <main className="app-main">
        <Outlet />
      </main>
      <TabBar />
    </div>
  );
}

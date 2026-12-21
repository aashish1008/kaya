import { NavLink } from 'react-router';
import { Dumbbell, House, TrendingUp, User, Utensils, type LucideIcon } from 'lucide-react';
import './TabBar.css';

type Tab = { to: string; label: string; icon: LucideIcon };

const TABS: readonly Tab[] = [
  { to: '/', label: 'Today', icon: House },
  { to: '/plan', label: 'Plan', icon: Dumbbell },
  { to: '/food', label: 'Food', icon: Utensils },
  { to: '/progress', label: 'Progress', icon: TrendingUp },
  { to: '/me', label: 'Me', icon: User },
];

export function TabBar() {
  return (
    <nav className="tab-bar" aria-label="Main">
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === '/'} className="tab-bar__item">
          <Icon size={22} strokeWidth={2} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

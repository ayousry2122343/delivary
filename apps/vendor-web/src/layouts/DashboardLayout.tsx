import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useAuth } from '../contexts/auth-context';
import {
  HomeIcon,
  ShoppingBagIcon,
  BookOpenIcon,
  Cog6ToothIcon,
  SunIcon,
  MoonIcon,
} from '@heroicons/react/24/outline';

const navItems = [
  { to: '/', icon: HomeIcon, labelKey: 'nav.dashboard' },
  { to: '/orders', icon: ShoppingBagIcon, labelKey: 'nav.orders' },
  { to: '/menu', icon: BookOpenIcon, labelKey: 'nav.menu' },
  { to: '/settings', icon: Cog6ToothIcon, labelKey: 'nav.settings' },
];

/** Dark-mode toggle: flips `html.dark` and persists localStorage['delivary-theme']
 *  (the same key the no-FOUC script in index.html reads before paint). */
function useTheme() {
  const [dark, setDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('delivary-theme', next ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  };
  return { dark, toggle };
}

export default function DashboardLayout() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { dark, toggle } = useTheme();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    navigate('/login');
    return null;
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Top header */}
      <header className="bg-surface border-b border-line sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl font-display font-bold text-brand-500">Delivary</span>
            <span className="text-xs bg-surface-sunken text-ink-soft px-2 py-0.5 rounded-full font-medium">
              {t('common.vendor')}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-ink-soft">{user.vendorName}</span>
            <button
              onClick={toggle}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-ink-soft hover:bg-surface-sunken transition-colors"
            >
              {dark ? <SunIcon className="w-5 h-5" /> : <MoonIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Content (offset for the desktop sidebar) */}
      <main className="max-w-5xl mx-auto px-4 py-6 pb-24 md:ps-60">
        <Outlet />
      </main>

      {/* Bottom navigation (mobile) */}
      <nav className="fixed bottom-0 inset-x-0 bg-surface border-t border-line md:hidden z-30">
        <div className="flex justify-around py-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 px-3 py-1 text-xs ${isActive ? 'text-brand-500' : 'text-ink-soft'}`
              }
            >
              <item.icon className="w-5 h-5" />
              <span>{t(item.labelKey)}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Sidebar (desktop) */}
      <aside className="hidden md:block fixed top-14 start-0 w-56 h-[calc(100vh-3.5rem)] bg-surface border-e border-line p-4">
        <nav className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive ? 'bg-brand-500 text-white' : 'text-ink-soft hover:bg-surface-sunken'
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              {t(item.labelKey)}
            </NavLink>
          ))}
        </nav>
      </aside>
    </div>
  );
}

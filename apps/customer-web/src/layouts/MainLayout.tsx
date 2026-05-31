import { Outlet, Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import {
  HomeIcon,
  ClipboardDocumentListIcon,
  ShoppingCartIcon,
  UserCircleIcon,
  SunIcon,
  MoonIcon,
} from '@heroicons/react/24/outline';
import {
  HomeIcon as HomeIconSolid,
  ClipboardDocumentListIcon as ClipboardSolid,
  ShoppingCartIcon as CartSolid,
  UserCircleIcon as UserSolid,
} from '@heroicons/react/24/solid';
import { useAuth } from '@/contexts/auth-context';
import { useCart } from '@/contexts/cart-context';
import { setLanguage } from '@/lib/i18n';

function useTheme() {
  const [dark, setDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('delivary-theme', dark ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

export default function MainLayout() {
  const { t, i18n } = useTranslation();
  const { isAuthenticated, user, logout } = useAuth();
  const { itemCount } = useCart();
  const location = useLocation();
  const { dark, toggle } = useTheme();

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  const toggleLocale = () => setLanguage(i18n.language === 'ar' ? 'en' : 'ar');
  const displayName = user?.fullName ?? user?.phone ?? '';

  const tabs = [
    { path: '/', label: t('nav.home'), Icon: HomeIcon, ActiveIcon: HomeIconSolid },
    { path: '/orders', label: t('nav.orders'), Icon: ClipboardDocumentListIcon, ActiveIcon: ClipboardSolid },
    { path: '/cart', label: t('nav.cart'), Icon: ShoppingCartIcon, ActiveIcon: CartSolid, badge: itemCount },
    { path: '/profile', label: t('nav.profile'), Icon: UserCircleIcon, ActiveIcon: UserSolid },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Header */}
      <header className="bg-surface/85 backdrop-blur-md border-b border-line sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-gradient-to-br from-brand-500 to-saffron rounded-xl flex items-center justify-center text-white font-extrabold text-lg shadow-lg shadow-brand-500/30">
              D
            </div>
            <span className="text-xl font-extrabold font-display tracking-tight">{t('app.name')}</span>
          </Link>

          <div className="flex items-center gap-1.5">
            <button
              onClick={toggle}
              aria-label="Toggle theme"
              className="w-9 h-9 grid place-items-center rounded-xl text-ink-soft hover:bg-surface-sunken hover:text-ink transition-colors"
            >
              {dark ? <SunIcon className="w-5 h-5" /> : <MoonIcon className="w-5 h-5" />}
            </button>
            <button
              onClick={toggleLocale}
              className="w-9 h-9 grid place-items-center rounded-xl text-sm font-semibold text-ink-soft hover:bg-surface-sunken hover:text-ink transition-colors"
            >
              {i18n.language === 'ar' ? 'EN' : 'عر'}
            </button>

            {isAuthenticated ? (
              <div className="flex items-center gap-2 ps-1">
                <span className="text-sm text-ink-soft hidden sm:inline">{displayName}</span>
                <button
                  onClick={logout}
                  className="text-sm font-medium text-danger hover:opacity-80 transition-opacity"
                >
                  {t('auth.logout')}
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="bg-brand-500 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-brand-600 transition-colors shadow-lg shadow-brand-500/25"
              >
                {t('auth.login')}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="pb-24 sm:pb-8">
        <Outlet />
      </main>

      {/* Bottom Nav (mobile) */}
      <nav className="fixed bottom-0 inset-x-0 bg-surface/90 backdrop-blur-md border-t border-line sm:hidden z-50">
        <div className="flex justify-around py-2">
          {tabs.map(({ path, label, Icon, ActiveIcon, badge }) => {
            const active = isActive(path);
            const TabIcon = active ? ActiveIcon : Icon;
            return (
              <Link
                key={path}
                to={path}
                className={`flex flex-col items-center gap-0.5 text-[11px] font-medium relative px-3 transition-colors ${
                  active ? 'text-brand-500' : 'text-ink-soft'
                }`}
              >
                <TabIcon className="w-6 h-6" />
                {badge ? (
                  <span className="absolute -top-0.5 end-2 min-w-4 h-4 px-1 bg-brand-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center font-num tabular-nums">
                    {badge > 9 ? '9+' : badge}
                  </span>
                ) : null}
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

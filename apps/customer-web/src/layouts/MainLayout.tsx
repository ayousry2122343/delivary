import { Outlet, Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  HomeIcon,
  ClipboardDocumentListIcon,
  ShoppingCartIcon,
  UserCircleIcon,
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

export default function MainLayout() {
  const { t, i18n } = useTranslation();
  const { isAuthenticated, user, logout } = useAuth();
  const { itemCount } = useCart();
  const location = useLocation();

  const isActive = (path: string) => location.pathname === path || location.pathname.startsWith(path + '/');

  const toggleLocale = () => {
    setLanguage(i18n.language === 'ar' ? 'en' : 'ar');
  };

  const displayName = user?.fullName ?? user?.phone ?? '';

  const tabs = [
    { path: '/', label: t('nav.home'), Icon: HomeIcon, ActiveIcon: HomeIconSolid },
    { path: '/orders', label: t('nav.orders'), Icon: ClipboardDocumentListIcon, ActiveIcon: ClipboardSolid },
    { path: '/cart', label: t('nav.cart'), Icon: ShoppingCartIcon, ActiveIcon: CartSolid, badge: itemCount },
    { path: '/profile', label: t('nav.profile'), Icon: UserCircleIcon, ActiveIcon: UserSolid },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary-500 rounded-xl flex items-center justify-center text-white font-bold text-base">
              D
            </div>
            <span className="text-lg font-bold text-gray-900">{t('app.name')}</span>
          </Link>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleLocale}
              className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
            >
              {i18n.language === 'ar' ? 'EN' : 'عر'}
            </button>

            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-600 hidden sm:inline">{displayName}</span>
                <button
                  onClick={logout}
                  className="text-sm text-red-500 hover:text-red-600 transition-colors"
                >
                  {t('auth.logout')}
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="bg-primary-500 text-white text-sm font-medium px-4 py-1.5 rounded-lg hover:bg-primary-600 transition-colors"
              >
                {t('auth.login')}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="pb-20 sm:pb-6">
        <Outlet />
      </main>

      {/* Bottom Nav (mobile) */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-gray-200 sm:hidden z-50">
        <div className="flex justify-around py-1.5">
          {tabs.map(({ path, label, Icon, ActiveIcon, badge }) => {
            const active = isActive(path);
            const TabIcon = active ? ActiveIcon : Icon;
            return (
              <Link
                key={path}
                to={path}
                className={`flex flex-col items-center gap-0.5 text-xs relative ${
                  active ? 'text-primary-500' : 'text-gray-500'
                }`}
              >
                <TabIcon className="w-6 h-6" />
                {badge ? (
                  <span className="absolute -top-1 end-1 w-4 h-4 bg-primary-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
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

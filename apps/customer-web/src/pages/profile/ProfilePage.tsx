import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MapPinIcon,
  HeartIcon,
  Cog6ToothIcon,
  ChevronRightIcon,
  ArrowRightOnRectangleIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '@/contexts/auth-context';
import { setLanguage } from '@/lib/i18n';

export default function ProfilePage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuth();

  if (!isAuthenticated) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <div className="w-20 h-20 bg-brand-500/10 rounded-full grid place-items-center mx-auto mb-4">
          <UserCircleIcon className="w-10 h-10 text-brand-500" />
        </div>
        <h2 className="text-xl font-display font-bold text-ink mb-2">{t('profile.title')}</h2>
        <p className="text-ink-soft mb-6">{t('profile.loginPrompt')}</p>
        <Link
          to="/login"
          className="inline-block bg-brand-500 text-white font-semibold px-6 py-2.5 rounded-xl hover:bg-brand-600 transition-colors shadow-lg shadow-brand-500/25"
        >
          {t('auth.login')}
        </Link>
      </div>
    );
  }

  const displayName = user?.fullName ?? user?.phone ?? '';
  const menuItems = [
    { icon: MapPinIcon, label: t('profile.addresses'), to: '/profile/addresses' },
    { icon: HeartIcon, label: t('profile.favorites'), to: '/profile/favorites' },
  ];

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {/* User Info */}
      <div className="bg-surface rounded-2xl border border-line p-4 mb-6 flex items-center gap-4">
        <div className="w-14 h-14 bg-gradient-to-br from-brand-500 to-saffron rounded-full flex items-center justify-center">
          <span className="text-white font-display font-bold text-xl">
            {displayName.charAt(0).toUpperCase()}
          </span>
        </div>
        <div>
          <h2 className="font-display font-bold text-ink">{displayName}</h2>
          {user?.email && <p className="text-sm text-ink-soft">{user.email}</p>}
          {user?.phone && <p className="text-sm font-num tabular-nums text-ink-soft" dir="ltr">{user.phone}</p>}
        </div>
      </div>

      {/* Menu */}
      <div className="bg-surface rounded-2xl border border-line divide-y divide-line mb-6">
        {menuItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-sunken transition-colors"
          >
            <item.icon className="w-5 h-5 text-ink-soft" />
            <span className="flex-1 text-ink">{item.label}</span>
            <ChevronRightIcon className="w-4 h-4 text-ink-soft rtl:rotate-180" />
          </Link>
        ))}
      </div>

      {/* Language Toggle */}
      <div className="bg-surface rounded-2xl border border-line divide-y divide-line mb-6">
        <button
          onClick={() => setLanguage(i18n.language === 'ar' ? 'en' : 'ar')}
          className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-surface-sunken transition-colors"
        >
          <Cog6ToothIcon className="w-5 h-5 text-ink-soft" />
          <span className="flex-1 text-start text-ink">{t('profile.language')}</span>
          <span className="text-sm text-ink-soft">
            {i18n.language === 'ar' ? 'العربية' : 'English'}
          </span>
        </button>
      </div>

      {/* Logout */}
      <button
        onClick={handleLogout}
        className="w-full flex items-center gap-3 px-4 py-3.5 bg-surface rounded-2xl border border-line text-danger hover:bg-surface-sunken transition-colors"
      >
        <ArrowRightOnRectangleIcon className="w-5 h-5" />
        <span>{t('auth.logout')}</span>
      </button>
    </div>
  );
}

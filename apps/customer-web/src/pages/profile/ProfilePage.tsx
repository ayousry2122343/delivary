import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MapPinIcon,
  HeartIcon,
  Cog6ToothIcon,
  ChevronRightIcon,
  ArrowRightStartOnRectangleIcon,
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
        <UserCircleIcon className="w-16 h-16 text-gray-300 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">{t('profile.title')}</h2>
        <p className="text-gray-500 mb-6">{t('profile.loginPrompt')}</p>
        <Link
          to="/login"
          className="inline-block bg-primary-500 text-white font-medium px-6 py-2.5 rounded-xl hover:bg-primary-600 transition-colors"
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
      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-6 flex items-center gap-4">
        <div className="w-14 h-14 bg-primary-100 rounded-full flex items-center justify-center">
          <span className="text-primary-600 font-bold text-xl">
            {displayName.charAt(0).toUpperCase()}
          </span>
        </div>
        <div>
          <h2 className="font-bold text-gray-900">{displayName}</h2>
          {user?.email && <p className="text-sm text-gray-500">{user.email}</p>}
          {user?.phone && <p className="text-sm text-gray-500" dir="ltr">{user.phone}</p>}
        </div>
      </div>

      {/* Menu */}
      <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100 mb-6">
        {menuItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex items-center gap-3 px-4 py-3.5 hover:bg-gray-50 transition-colors"
          >
            <item.icon className="w-5 h-5 text-gray-500" />
            <span className="flex-1 text-gray-900">{item.label}</span>
            <ChevronRightIcon className="w-4 h-4 text-gray-400 rtl:rotate-180" />
          </Link>
        ))}
      </div>

      {/* Language Toggle */}
      <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100 mb-6">
        <button
          onClick={() => setLanguage(i18n.language === 'ar' ? 'en' : 'ar')}
          className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-gray-50 transition-colors"
        >
          <Cog6ToothIcon className="w-5 h-5 text-gray-500" />
          <span className="flex-1 text-start text-gray-900">{t('profile.language')}</span>
          <span className="text-sm text-gray-500">
            {i18n.language === 'ar' ? 'العربية' : 'English'}
          </span>
        </button>
      </div>

      {/* Logout */}
      <button
        onClick={handleLogout}
        className="w-full flex items-center gap-3 px-4 py-3.5 bg-white rounded-2xl border border-gray-100 text-red-500 hover:bg-red-50 transition-colors"
      >
        <ArrowRightStartOnRectangleIcon className="w-5 h-5" />
        <span>{t('auth.logout')}</span>
      </button>
    </div>
  );
}

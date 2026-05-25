import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/24/solid';
import { useAuth } from '@/contexts/auth-context';
import { vendorsApi, type Vendor } from '@/api/vendors.api';

const CATEGORIES = [
  { key: 'food', type: 'restaurant', icon: '🍕', color: 'bg-orange-50 text-orange-600' },
  { key: 'grocery', type: 'grocery', icon: '🛒', color: 'bg-green-50 text-green-600' },
  { key: 'pharmacy', type: 'pharmacy', icon: '💊', color: 'bg-blue-50 text-blue-600' },
  { key: 'parcels', type: 'parcel', icon: '📦', color: 'bg-purple-50 text-purple-600' },
];

function VendorCard({ vendor }: { vendor: Vendor }) {
  const { t, i18n } = useTranslation();
  const name = i18n.language === 'ar' && vendor.nameAr ? vendor.nameAr : vendor.name;
  const deliveryText =
    vendor.deliveryFee === 0
      ? t('vendor.freeDelivery')
      : t('vendor.deliveryFee', { fee: `${vendor.deliveryFee} EGP` });

  return (
    <Link
      to={`/vendors/${vendor.slug}`}
      className="bg-white rounded-2xl border border-gray-100 overflow-hidden hover:shadow-md transition-shadow"
    >
      <div className="h-36 bg-gray-100 relative">
        {vendor.coverUrl ? (
          <img src={vendor.coverUrl} alt={name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-4xl text-gray-300">
            {CATEGORIES.find((c) => c.type === vendor.type)?.icon ?? '🍽️'}
          </div>
        )}
        {!vendor.isOpen && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <span className="text-white font-semibold text-sm bg-black/60 px-3 py-1 rounded-full">
              {t('vendor.closed')}
            </span>
          </div>
        )}
        {vendor.logoUrl && (
          <img
            src={vendor.logoUrl}
            alt=""
            className="absolute bottom-2 start-3 w-12 h-12 rounded-xl border-2 border-white shadow bg-white object-cover"
          />
        )}
      </div>
      <div className="p-3">
        <h3 className="font-semibold text-gray-900 truncate">{name}</h3>
        <div className="flex items-center gap-2 mt-1 text-sm text-gray-500">
          {vendor.rating != null && (
            <span className="flex items-center gap-0.5">
              <StarIcon className="w-4 h-4 text-yellow-400" />
              {vendor.rating.toFixed(1)}
            </span>
          )}
          <span>{deliveryText}</span>
          {vendor.estimatedDeliveryMin != null && vendor.estimatedDeliveryMax != null && (
            <span>
              {t('vendor.estimatedTime', {
                min: vendor.estimatedDeliveryMin,
                max: vendor.estimatedDeliveryMax,
              })}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    vendorsApi
      .list({ limit: 8 })
      .then(({ data }) => setVendors(data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const displayName = user?.fullName ?? user?.phone ?? '';

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {/* Greeting */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">
          {isAuthenticated
            ? t('home.greeting', { name: displayName })
            : t('home.greetingGuest')}
        </h1>
        <p className="text-gray-500 mt-0.5">{t('app.tagline')}</p>
      </div>

      {/* Search */}
      <button
        onClick={() => navigate('/search')}
        className="w-full flex items-center gap-3 ps-4 pe-4 py-3.5 bg-white border border-gray-200 rounded-2xl text-base text-gray-400 shadow-sm mb-8 text-start hover:border-gray-300 transition-colors"
      >
        <MagnifyingGlassIcon className="w-5 h-5 shrink-0" />
        <span>{t('nav.search')}</span>
      </button>

      {/* Categories */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">{t('home.categories')}</h2>
        <div className="grid grid-cols-4 gap-3">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.key}
              to={`/vendors?type=${cat.type}`}
              className="flex flex-col items-center gap-2 p-4 rounded-2xl border border-gray-100 bg-white hover:shadow-md transition-shadow"
            >
              <div
                className={`w-14 h-14 rounded-xl flex items-center justify-center text-2xl ${cat.color}`}
              >
                {cat.icon}
              </div>
              <span className="text-xs font-medium text-gray-700">
                {t(`home.${cat.key}`)}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Popular Near You */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">{t('home.nearYou')}</h2>
          <Link
            to="/vendors"
            className="text-sm text-primary-500 hover:text-primary-600 font-medium"
          >
            {t('home.viewAll')}
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-gray-100 overflow-hidden animate-pulse">
                <div className="h-36 bg-gray-200" />
                <div className="p-3 space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-3/4" />
                  <div className="h-3 bg-gray-200 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : vendors.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {vendors.map((v) => (
              <VendorCard key={v.id} vendor={v} />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
            <div className="w-20 h-20 bg-primary-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-4xl">{'🍕'}</span>
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">{t('vendor.noResults')}</h3>
          </div>
        )}
      </section>
    </div>
  );
}

import { useState, useEffect, type ComponentType, type SVGProps } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MagnifyingGlassIcon,
  FireIcon,
  ShoppingBagIcon,
  BeakerIcon,
  CubeIcon,
  ClockIcon,
  BuildingStorefrontIcon,
  FaceFrownIcon,
} from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/24/solid';
import { useAuth } from '@/contexts/auth-context';
import { vendorsApi, type Vendor } from '@/api/vendors.api';

type IconType = ComponentType<SVGProps<SVGSVGElement>>;

const CATEGORIES: {
  key: string;
  type: string;
  Icon: IconType;
  tint: string;
}[] = [
  { key: 'food', type: 'restaurant', Icon: FireIcon, tint: 'bg-brand-500/10 text-brand-500' },
  { key: 'grocery', type: 'grocery', Icon: ShoppingBagIcon, tint: 'bg-success/10 text-success' },
  { key: 'pharmacy', type: 'pharmacy', Icon: BeakerIcon, tint: 'bg-teal/10 text-teal' },
  { key: 'parcels', type: 'parcel', Icon: CubeIcon, tint: 'bg-accent/10 text-accent' },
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
      className="group block rounded-2xl border border-line overflow-hidden bg-surface transition-all hover:shadow-xl hover:shadow-black/10 hover:-translate-y-0.5"
    >
      <div className="h-44 relative">
        {vendor.coverUrl ? (
          <img src={vendor.coverUrl} alt={name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-brand-400 to-brand-700 grid place-items-center">
            <BuildingStorefrontIcon className="w-12 h-12 text-white/40" />
          </div>
        )}
        {/* bottom scrim for legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />

        {/* rating badge */}
        {vendor.rating != null && (
          <span className="absolute top-3 start-3 flex items-center gap-1 bg-black/55 backdrop-blur-sm text-saffron text-xs font-bold px-2.5 py-1 rounded-full">
            <StarIcon className="w-3.5 h-3.5" />
            <span className="font-num tabular-nums">{vendor.rating.toFixed(1)}</span>
          </span>
        )}

        {!vendor.isOpen && (
          <div className="absolute inset-0 bg-black/55 grid place-items-center">
            <span className="text-white font-semibold text-sm bg-black/60 px-3 py-1 rounded-full">
              {t('vendor.closed')}
            </span>
          </div>
        )}

        {/* overlaid title + meta */}
        <div className="absolute bottom-0 inset-x-0 p-4">
          <h3 className="font-display font-extrabold text-lg text-white truncate">{name}</h3>
          <div className="flex items-center gap-3 mt-1 text-[13px] text-white/85">
            {vendor.estimatedDeliveryMin != null && vendor.estimatedDeliveryMax != null && (
              <span className="flex items-center gap-1">
                <ClockIcon className="w-3.5 h-3.5" />
                <span className="font-num tabular-nums">
                  {vendor.estimatedDeliveryMin}–{vendor.estimatedDeliveryMax}
                </span>{' '}
                {t('vendor.min', { defaultValue: 'min' })}
              </span>
            )}
            <span>{deliveryText}</span>
          </div>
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
        <h1 className="text-2xl font-extrabold font-display text-ink">
          {isAuthenticated ? t('home.greeting', { name: displayName }) : t('home.greetingGuest')}
        </h1>
        <p className="text-ink-soft mt-0.5">{t('app.tagline')}</p>
      </div>

      {/* Search */}
      <button
        onClick={() => navigate('/search')}
        className="w-full flex items-center gap-3 px-4 py-3.5 bg-surface border border-line rounded-2xl text-base text-ink-soft shadow-sm shadow-black/5 mb-8 text-start hover:border-brand-300 transition-colors"
      >
        <MagnifyingGlassIcon className="w-5 h-5 shrink-0 text-brand-500" />
        <span>{t('nav.search')}</span>
      </button>

      {/* Categories */}
      <section className="mb-8">
        <h2 className="text-lg font-bold font-display text-ink mb-4">{t('home.categories')}</h2>
        <div className="grid grid-cols-4 gap-3">
          {CATEGORIES.map(({ key, type, Icon, tint }) => (
            <Link
              key={key}
              to={`/vendors?type=${type}`}
              className="flex flex-col items-center gap-2 p-4 rounded-2xl border border-line bg-surface hover:shadow-md hover:shadow-black/5 hover:-translate-y-0.5 transition-all"
            >
              <div className={`w-14 h-14 rounded-2xl grid place-items-center ${tint}`}>
                <Icon className="w-7 h-7" />
              </div>
              <span className="text-xs font-semibold text-ink">{t(`home.${key}`)}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Popular Near You */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold font-display text-ink">{t('home.nearYou')}</h2>
          <Link to="/vendors" className="text-sm text-brand-500 hover:text-brand-600 font-semibold">
            {t('home.viewAll')}
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-line overflow-hidden bg-surface animate-pulse">
                <div className="h-44 bg-surface-sunken" />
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
          <div className="bg-surface rounded-2xl border border-line p-10 text-center">
            <div className="w-20 h-20 bg-brand-500/10 rounded-full grid place-items-center mx-auto mb-4">
              <FaceFrownIcon className="w-10 h-10 text-brand-500" />
            </div>
            <h3 className="text-xl font-bold font-display text-ink mb-1">{t('vendor.noResults')}</h3>
            <p className="text-ink-soft text-sm">{t('app.tagline')}</p>
          </div>
        )}
      </section>
    </div>
  );
}

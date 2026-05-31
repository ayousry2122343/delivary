import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/auth-context';
import { analyticsApi, type VendorDashboard } from '../../api/analytics.api';
import { ordersApi } from '../../api/orders.api';
import {
  ClockIcon,
  CurrencyDollarIcon,
  ShoppingBagIcon,
  StarIcon,
  UsersIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline';

export default function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [data, setData] = useState<VendorDashboard | null>(null);
  const [pending, setPending] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      analyticsApi.getDashboard().then(setData).catch(() => {}),
      ordersApi
        .list({ status: 'PENDING', limit: 1 })
        .then((r) => setPending(r.total))
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  const stats = data
    ? [
        { key: 'orders', label: t('dashboard.todayOrders'), value: String(data.todayOrders), icon: ShoppingBagIcon, span: '' },
        { key: 'pending', label: t('dashboard.pendingOrders'), value: String(pending), icon: ExclamationCircleIcon, span: '' },
        { key: 'rating', label: t('dashboard.avgRating'), value: data.avgRating != null ? data.avgRating.toFixed(1) : '—', icon: StarIcon, span: '' },
        { key: 'delivery', label: t('dashboard.avgDelivery'), value: data.avgDeliveryMinutes != null ? `${Math.round(data.avgDeliveryMinutes)}m` : '—', icon: ClockIcon, span: '' },
        { key: 'customers', label: t('dashboard.activeCustomers'), value: String(data.activeCustomers), icon: UsersIcon, span: 'col-span-2' },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-ink">
          {t('dashboard.welcome', { name: user?.vendorName || '' })}
        </h1>
        <p className="text-ink-soft">{t('dashboard.overview')}</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={`bg-surface border border-line rounded-2xl h-32 animate-pulse ${i === 0 ? 'col-span-2' : ''}`} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Revenue hero — the single orange accent */}
          <div className="col-span-2 bg-surface border border-line rounded-2xl p-5 flex flex-col justify-between min-h-[8rem]">
            <div className="flex items-center justify-between">
              <span className="text-sm text-ink-soft">{t('dashboard.todayRevenue')}</span>
              <span className="w-9 h-9 rounded-xl bg-brand-500/10 text-brand-500 flex items-center justify-center">
                <CurrencyDollarIcon className="w-5 h-5" />
              </span>
            </div>
            <p className="font-display text-3xl font-bold text-ink tabular-nums">
              {data ? data.todayRevenue.toFixed(2) : '0.00'}
              <span className="ms-1 text-base font-sans font-medium text-ink-soft">EGP</span>
            </p>
          </div>

          {stats.map((s) => (
            <div
              key={s.key}
              className={`bg-surface border border-line rounded-2xl p-4 flex flex-col justify-between min-h-[8rem] ${s.span}`}
            >
              <span className="w-8 h-8 rounded-lg bg-surface-sunken text-ink-soft flex items-center justify-center">
                <s.icon className="w-4 h-4" />
              </span>
              <div>
                <p className="font-display text-2xl font-bold text-ink tabular-nums">{s.value}</p>
                <p className="text-xs text-ink-soft">{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {data && data.topProducts.length > 0 && (
        <div className="bg-surface border border-line rounded-2xl p-4">
          <h2 className="font-display font-semibold text-ink mb-3">{t('dashboard.topProducts')}</h2>
          <ul className="divide-y divide-line">
            {data.topProducts.map((p) => (
              <li key={p.name} className="flex items-center justify-between py-2 text-sm">
                <span className="text-ink">{p.name}</span>
                <span className="text-ink-soft tabular-nums">
                  {p.quantity} · {p.revenue.toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

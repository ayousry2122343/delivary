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

  const kpiCards = data
    ? [
        { label: t('dashboard.todayOrders'), value: data.todayOrders, icon: ShoppingBagIcon, color: 'bg-blue-50 text-blue-600' },
        { label: t('dashboard.todayRevenue'), value: data.todayRevenue.toFixed(2), icon: CurrencyDollarIcon, color: 'bg-green-50 text-green-600' },
        { label: t('dashboard.pendingOrders'), value: pending, icon: ExclamationCircleIcon, color: 'bg-orange-50 text-orange-600' },
        { label: t('dashboard.avgRating'), value: data.avgRating != null ? data.avgRating.toFixed(1) : '—', icon: StarIcon, color: 'bg-yellow-50 text-yellow-600' },
        { label: t('dashboard.avgDelivery'), value: data.avgDeliveryMinutes != null ? `${Math.round(data.avgDeliveryMinutes)}m` : '—', icon: ClockIcon, color: 'bg-purple-50 text-purple-600' },
        { label: t('dashboard.activeCustomers'), value: data.activeCustomers, icon: UsersIcon, color: 'bg-emerald-50 text-emerald-600' },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          {t('dashboard.welcome', { name: user?.vendorName || '' })}
        </h1>
        <p className="text-gray-500">{t('dashboard.overview')}</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl p-4 h-24 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {kpiCards.map((card) => (
            <div key={card.label} className="bg-white rounded-xl p-4 shadow-sm">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${card.color} mb-3`}>
                <card.icon className="w-5 h-5" />
              </div>
              <p className="text-2xl font-bold text-gray-900">{card.value}</p>
              <p className="text-sm text-gray-500">{card.label}</p>
            </div>
          ))}
        </div>
      )}

      {data && data.topProducts.length > 0 && (
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <h2 className="font-semibold text-gray-900 mb-3">{t('dashboard.topProducts')}</h2>
          <ul className="divide-y">
            {data.topProducts.map((p) => (
              <li key={p.name} className="flex items-center justify-between py-2 text-sm">
                <span className="text-gray-700">{p.name}</span>
                <span className="text-gray-500">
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

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/auth-context';
import { analyticsApi, type VendorKPIs } from '../../api/analytics.api';
import {
  ClockIcon,
  CurrencyDollarIcon,
  ShoppingBagIcon,
  StarIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline';

export default function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [kpis, setKpis] = useState<VendorKPIs | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    analyticsApi
      .getKPIs()
      .then((res) => setKpis(res.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const kpiCards = kpis
    ? [
        { label: t('dashboard.todayOrders'), value: kpis.todayOrders, icon: ShoppingBagIcon, color: 'bg-blue-50 text-blue-600' },
        { label: t('dashboard.todayRevenue'), value: `$${kpis.todayRevenue.toFixed(2)}`, icon: CurrencyDollarIcon, color: 'bg-green-50 text-green-600' },
        { label: t('dashboard.pendingOrders'), value: kpis.pendingOrders, icon: ExclamationCircleIcon, color: 'bg-orange-50 text-orange-600' },
        { label: t('dashboard.avgRating'), value: kpis.avgRating.toFixed(1), icon: StarIcon, color: 'bg-yellow-50 text-yellow-600' },
        { label: t('dashboard.avgPrepTime'), value: `${kpis.avgPrepTime}m`, icon: ClockIcon, color: 'bg-purple-50 text-purple-600' },
        { label: t('dashboard.acceptanceRate'), value: `${kpis.acceptanceRate}%`, icon: CheckCircleIcon, color: 'bg-emerald-50 text-emerald-600' },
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
    </div>
  );
}

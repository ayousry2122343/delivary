import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ClipboardDocumentListIcon,
  ClockIcon,
  BuildingStorefrontIcon,
} from '@heroicons/react/24/outline';
import { ordersApi, type Order } from '@/api/orders.api';
import { useAuth } from '@/contexts/auth-context';

// Real backend OrderStatus enum (UPPERCASE). Active = not-yet-terminal.
const ACTIVE_STATUSES = [
  'PENDING',
  'PENDING_RX_VERIFICATION',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'PICKED_UP',
  'ON_THE_WAY',
];

function statusColor(status: string): string {
  switch (status) {
    case 'DELIVERED':
      return 'bg-success/10 text-success';
    case 'CANCELLED':
      return 'bg-danger/10 text-danger';
    case 'REFUNDED':
      return 'bg-warning/10 text-warning';
    case 'ON_THE_WAY':
    case 'PICKED_UP':
      return 'bg-brand-500/10 text-brand-500';
    default:
      return 'bg-warning/10 text-warning';
  }
}

export default function OrdersPage() {
  const { t, i18n } = useTranslation();
  const { isAuthenticated } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'active' | 'past'>('active');

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    ordersApi
      .list({ limit: 50 })
      .then(({ data }) => setOrders(data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <div className="w-20 h-20 bg-brand-500/10 rounded-full grid place-items-center mx-auto mb-4">
          <ClipboardDocumentListIcon className="w-10 h-10 text-brand-500" />
        </div>
        <h2 className="text-xl font-display font-bold text-ink mb-2">{t('orders.empty')}</h2>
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

  const activeOrders = orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const pastOrders = orders.filter((o) => !ACTIVE_STATUSES.includes(o.status));
  const displayed = tab === 'active' ? activeOrders : pastOrders;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <h1 className="text-xl font-display font-bold text-ink mb-4">{t('orders.title')}</h1>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        {(['active', 'past'] as const).map((tabKey) => (
          <button
            key={tabKey}
            onClick={() => setTab(tabKey)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
              tab === tabKey
                ? 'bg-brand-500 text-white'
                : 'bg-surface text-ink-soft border border-line'
            }`}
          >
            {t(`orders.${tabKey}`)}
            {tabKey === 'active' && activeOrders.length > 0 && (
              <span className="ms-1.5 bg-white/20 text-white px-1.5 py-0.5 rounded-full text-xs font-num tabular-nums">
                {activeOrders.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-line bg-surface p-4 animate-pulse space-y-2">
              <div className="h-4 bg-surface-sunken rounded w-1/3" />
              <div className="h-3 bg-surface-sunken rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : displayed.length > 0 ? (
        <div className="space-y-3">
          {displayed.map((order) => (
            <Link
              key={order.id}
              to={`/orders/${order.id}`}
              className="block rounded-2xl border border-line bg-surface p-4 hover:shadow-xl hover:shadow-black/10 hover:-translate-y-0.5 transition-all"
            >
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="font-display font-semibold text-ink">
                    {order.vendor
                      ? i18n.language === 'ar'
                        ? order.vendor.nameAr
                        : order.vendor.nameEn
                      : ''}
                  </h3>
                  <p className="text-xs text-ink-soft mt-0.5 font-num tabular-nums">
                    {t('orders.orderNumber', { number: order.orderNumber })}
                  </p>
                </div>
                <span
                  className={`text-xs font-medium px-2.5 py-1 rounded-full ${statusColor(order.status)}`}
                >
                  {t(`orders.status.${order.status}`)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-ink-soft">
                  <ClockIcon className="w-4 h-4 shrink-0" />
                  <span className="font-num tabular-nums">
                    {new Date(order.createdAt).toLocaleDateString()}
                  </span>
                </span>
                <span className="font-semibold text-ink">
                  <span className="font-num tabular-nums">{order.total}</span> {order.currency}
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-16">
          <div className="w-20 h-20 bg-brand-500/10 rounded-full grid place-items-center mx-auto mb-4">
            <BuildingStorefrontIcon className="w-10 h-10 text-brand-500" />
          </div>
          <p className="text-ink-soft">{t('orders.emptyDesc')}</p>
        </div>
      )}
    </div>
  );
}

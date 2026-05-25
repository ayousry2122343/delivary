import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardDocumentListIcon } from '@heroicons/react/24/outline';
import { ordersApi, type Order } from '@/api/orders.api';
import { useAuth } from '@/contexts/auth-context';

const ACTIVE_STATUSES = [
  'created',
  'payment_pending',
  'vendor_accepted',
  'preparing',
  'ready_for_pickup',
  'picked_up',
  'in_transit',
];

function statusColor(status: string): string {
  switch (status) {
    case 'delivered':
      return 'bg-green-100 text-green-700';
    case 'cancelled':
    case 'failed':
    case 'vendor_rejected':
      return 'bg-red-100 text-red-700';
    case 'refunded':
      return 'bg-yellow-100 text-yellow-700';
    case 'in_transit':
    case 'picked_up':
      return 'bg-blue-100 text-blue-700';
    default:
      return 'bg-gray-100 text-gray-700';
  }
}

export default function OrdersPage() {
  const { t } = useTranslation();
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
        <ClipboardDocumentListIcon className="w-16 h-16 text-gray-300 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">{t('orders.empty')}</h2>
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

  const activeOrders = orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const pastOrders = orders.filter((o) => !ACTIVE_STATUSES.includes(o.status));
  const displayed = tab === 'active' ? activeOrders : pastOrders;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <h1 className="text-xl font-bold text-gray-900 mb-4">{t('orders.title')}</h1>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        {(['active', 'past'] as const).map((tabKey) => (
          <button
            key={tabKey}
            onClick={() => setTab(tabKey)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
              tab === tabKey
                ? 'bg-primary-500 text-white'
                : 'bg-white text-gray-600 border border-gray-200'
            }`}
          >
            {t(`orders.${tabKey}`)}
            {tabKey === 'active' && activeOrders.length > 0 && (
              <span className="ms-1.5 bg-white/20 text-white px-1.5 py-0.5 rounded-full text-xs">
                {activeOrders.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl p-4 animate-pulse space-y-2">
              <div className="h-4 bg-gray-200 rounded w-1/3" />
              <div className="h-3 bg-gray-200 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : displayed.length > 0 ? (
        <div className="space-y-3">
          {displayed.map((order) => (
            <Link
              key={order.id}
              to={`/orders/${order.id}`}
              className="block bg-white rounded-xl border border-gray-100 p-4 hover:shadow-sm transition-shadow"
            >
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="font-semibold text-gray-900">{order.vendorName}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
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
                <span className="text-gray-500">
                  {new Date(order.createdAt).toLocaleDateString()}
                </span>
                <span className="font-semibold text-gray-900">{order.total} EGP</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-16">
          <ClipboardDocumentListIcon className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">{t('orders.emptyDesc')}</p>
        </div>
      )}
    </div>
  );
}

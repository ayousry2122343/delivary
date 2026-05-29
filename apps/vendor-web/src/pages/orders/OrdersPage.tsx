import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ordersApi, type VendorOrder } from '../../api/orders.api';
import { CheckIcon, XMarkIcon, ClockIcon, FireIcon } from '@heroicons/react/24/outline';

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  ACCEPTED: 'bg-blue-100 text-blue-800',
  PREPARING: 'bg-purple-100 text-purple-800',
  READY: 'bg-green-100 text-green-800',
  PICKED_UP: 'bg-indigo-100 text-indigo-800',
  ON_THE_WAY: 'bg-indigo-100 text-indigo-800',
  DELIVERED: 'bg-gray-100 text-gray-600',
  CANCELLED: 'bg-red-100 text-red-800',
};

const ACTIVE_STATUSES = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY'];

export default function OrdersPage() {
  const { t } = useTranslation();
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [filter, setFilter] = useState<string>('active');
  const [loading, setLoading] = useState(true);

  const fetchOrders = () => {
    setLoading(true);
    // The API status filter accepts a single OrderStatus; the "active" view spans
    // several statuses, so we fetch all and filter client-side.
    ordersApi
      .list({ limit: 50 })
      .then((res) => setOrders(res.orders))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchOrders(); }, []);

  const visible =
    filter === 'active' ? orders.filter((o) => ACTIVE_STATUSES.includes(o.status)) : orders;

  const handleAccept = async (id: string) => {
    await ordersApi.accept(id);
    fetchOrders();
  };

  const handleReject = async (id: string) => {
    const reason = prompt(t('orders.rejectReason'));
    if (reason) {
      await ordersApi.reject(id, reason);
      fetchOrders();
    }
  };

  const handlePreparing = async (id: string) => {
    await ordersApi.startPreparing(id);
    fetchOrders();
  };

  const handleReady = async (id: string) => {
    await ordersApi.markReady(id);
    fetchOrders();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('orders.title')}</h1>

      <div className="flex gap-2">
        {['active', 'all'].map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === tab ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {t(`orders.${tab}`)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl h-28 animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="text-center py-12 text-gray-400">{t('orders.noOrders')}</div>
      ) : (
        <div className="space-y-3">
          {visible.map((order) => (
            <div key={order.id} className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="font-semibold text-gray-900">#{order.orderNumber}</span>
                  <span className={`ms-2 px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[order.status] || 'bg-gray-100'}`}>
                    {order.status}
                  </span>
                </div>
                <span className="text-sm text-gray-400">
                  {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              <p className="text-sm text-gray-600 mb-1">{order.items.length} {t('orders.items')}</p>
              <p className="text-sm font-medium text-gray-900">{order.total.toFixed(2)}</p>

              {order.status === 'PENDING' && (
                <div className="flex gap-2 mt-3">
                  <button onClick={() => handleAccept(order.id)} className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700">
                    <CheckIcon className="w-4 h-4" /> {t('orders.accept')}
                  </button>
                  <button onClick={() => handleReject(order.id)} className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-600 text-sm rounded-lg hover:bg-red-100">
                    <XMarkIcon className="w-4 h-4" /> {t('orders.reject')}
                  </button>
                </div>
              )}

              {order.status === 'ACCEPTED' && (
                <div className="flex gap-2 mt-3">
                  <button onClick={() => handlePreparing(order.id)} className="flex items-center gap-1 px-3 py-1.5 bg-purple-600 text-white text-sm rounded-lg hover:bg-purple-700">
                    <FireIcon className="w-4 h-4" /> {t('orders.startPreparing')}
                  </button>
                </div>
              )}

              {order.status === 'PREPARING' && (
                <div className="flex gap-2 mt-3">
                  <button onClick={() => handleReady(order.id)} className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700">
                    <ClockIcon className="w-4 h-4" /> {t('orders.markReady')}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ordersApi, type VendorOrder } from '../../api/orders.api';
import { CheckIcon, XMarkIcon, ClockIcon, FireIcon } from '@heroicons/react/24/outline';

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-warning/15 text-warning',
  ACCEPTED: 'bg-accent/15 text-accent',
  PREPARING: 'bg-brand-500/15 text-brand-600',
  READY: 'bg-success/15 text-success',
  PICKED_UP: 'bg-teal/15 text-teal',
  ON_THE_WAY: 'bg-teal/15 text-teal',
  DELIVERED: 'bg-surface-sunken text-ink-soft',
  CANCELLED: 'bg-danger/15 text-danger',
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
      <h1 className="text-2xl font-display font-bold text-ink">{t('orders.title')}</h1>

      <div className="flex gap-2">
        {['active', 'all'].map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === tab ? 'bg-brand-500 text-white' : 'bg-surface-sunken text-ink-soft hover:text-ink'
            }`}
          >
            {t(`orders.${tab}`)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-surface border border-line rounded-2xl h-28 animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="text-center py-12 text-ink-soft">{t('orders.noOrders')}</div>
      ) : (
        <div className="space-y-3">
          {visible.map((order) => (
            <div key={order.id} className="bg-surface border border-line rounded-2xl p-4">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="font-display font-semibold text-ink tabular-nums">#{order.orderNumber}</span>
                  <span className={`ms-2 px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[order.status] || 'bg-surface-sunken text-ink-soft'}`}>
                    {order.status}
                  </span>
                </div>
                <span className="text-sm text-ink-soft tabular-nums">
                  {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              <p className="text-sm text-ink-soft mb-1 tabular-nums">{order.items.length} {t('orders.items')}</p>
              <p className="text-sm font-medium text-ink tabular-nums">{order.total.toFixed(2)} EGP</p>

              {order.status === 'PENDING' && (
                <div className="flex gap-2 mt-3">
                  <button onClick={() => handleAccept(order.id)} className="flex items-center gap-1 px-3 py-1.5 bg-brand-500 text-white text-sm rounded-lg hover:bg-brand-600 transition-colors">
                    <CheckIcon className="w-4 h-4" /> {t('orders.accept')}
                  </button>
                  <button onClick={() => handleReject(order.id)} className="flex items-center gap-1 px-3 py-1.5 bg-danger/10 text-danger text-sm rounded-lg hover:bg-danger/20 transition-colors">
                    <XMarkIcon className="w-4 h-4" /> {t('orders.reject')}
                  </button>
                </div>
              )}

              {order.status === 'ACCEPTED' && (
                <div className="flex gap-2 mt-3">
                  <button onClick={() => handlePreparing(order.id)} className="flex items-center gap-1 px-3 py-1.5 bg-brand-500 text-white text-sm rounded-lg hover:bg-brand-600 transition-colors">
                    <FireIcon className="w-4 h-4" /> {t('orders.startPreparing')}
                  </button>
                </div>
              )}

              {order.status === 'PREPARING' && (
                <div className="flex gap-2 mt-3">
                  <button onClick={() => handleReady(order.id)} className="flex items-center gap-1 px-3 py-1.5 bg-brand-500 text-white text-sm rounded-lg hover:bg-brand-600 transition-colors">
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

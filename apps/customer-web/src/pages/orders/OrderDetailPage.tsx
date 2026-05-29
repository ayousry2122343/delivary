import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ClockIcon,
  TruckIcon,
  XCircleIcon,
} from '@heroicons/react/24/solid';
import { CheckCircleIcon as CheckCircleOutlineIcon } from '@heroicons/react/24/outline';
import { ordersApi, type Order } from '@/api/orders.api';

const STATUS_FLOW = [
  'created',
  'vendor_accepted',
  'preparing',
  'ready_for_pickup',
  'picked_up',
  'in_transit',
  'delivered',
];

function statusIcon(status: string) {
  switch (status) {
    case 'delivered':
      return <CheckCircleIcon className="w-5 h-5 text-success" />;
    case 'cancelled':
    case 'failed':
    case 'vendor_rejected':
      return <XCircleIcon className="w-5 h-5 text-danger" />;
    case 'in_transit':
    case 'picked_up':
      return <TruckIcon className="w-5 h-5 text-brand-500" />;
    default:
      return <ClockIcon className="w-5 h-5 text-ink-soft" />;
  }
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    ordersApi
      .getById(id)
      .then(({ data }) => setOrder(data.data))
      .catch(() => navigate('/orders'))
      .finally(() => setLoading(false));
  }, [id, navigate]);

  if (loading || !order) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-6">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-surface-sunken rounded w-1/3" />
          <div className="h-4 bg-surface-sunken rounded w-1/2" />
          <div className="h-32 bg-surface-sunken rounded-xl" />
        </div>
      </div>
    );
  }

  const currentStep = STATUS_FLOW.indexOf(order.status);
  const isCancelled = ['cancelled', 'failed', 'vendor_rejected', 'refunded'].includes(order.status);

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate('/orders')}
          className="w-9 h-9 rounded-full bg-surface-sunken flex items-center justify-center hover:bg-surface-sunken/70 transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4 text-ink-soft rtl:rotate-180" />
        </button>
        <div>
          <h1 className="text-lg font-bold font-display text-ink font-num tabular-nums">
            {t('orders.orderNumber', { number: order.orderNumber })}
          </h1>
          <p className="text-sm text-ink-soft font-display">{order.vendorName}</p>
        </div>
      </div>

      {/* Status Timeline */}
      <div className="rounded-2xl border border-line bg-surface p-4 mb-6">
        <div className="flex items-center gap-2 mb-4">
          {statusIcon(order.status)}
          <span className="font-semibold font-display text-ink">
            {t(`orders.status.${order.status}`)}
          </span>
        </div>

        {!isCancelled && (
          <ol className="relative">
            {STATUS_FLOW.map((step, idx) => {
              const isCompleted = idx < currentStep;
              const isCurrent = idx === currentStep;
              const isLast = idx === STATUS_FLOW.length - 1;
              return (
                <li key={step} className="relative flex items-start gap-3 pb-5 last:pb-0">
                  {!isLast && (
                    <span
                      className={`absolute top-6 bottom-0 w-0.5 start-3 -translate-x-1/2 rtl:translate-x-1/2 ${
                        idx < currentStep ? 'bg-noor-gold' : 'bg-line'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`relative z-10 grid place-items-center w-6 h-6 rounded-full shrink-0 ${
                      isCompleted
                        ? 'bg-noor-gold text-white'
                        : isCurrent
                        ? 'bg-brand-500 text-white'
                        : 'border border-line text-ink-soft'
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircleIcon className="w-4 h-4" />
                    ) : isCurrent ? (
                      <CheckCircleOutlineIcon className="w-4 h-4" />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    )}
                  </span>
                  <span
                    className={`pt-0.5 text-sm font-display ${
                      isCompleted
                        ? 'text-noor-gold font-medium'
                        : isCurrent
                        ? 'text-brand-500 font-semibold'
                        : 'text-ink-soft'
                    }`}
                  >
                    {t(`orders.status.${step}`)}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Items */}
      <section className="mb-6">
        <h2 className="text-sm font-semibold font-display text-ink-soft uppercase mb-3">
          {t('cart.items', { count: order.items.length })}
        </h2>
        <div className="rounded-2xl border border-line bg-surface divide-y divide-line">
          {order.items.map((item) => {
            const name =
              i18n.language === 'ar' && item.productNameAr
                ? item.productNameAr
                : item.productName;
            return (
              <div key={item.id} className="p-3 flex justify-between">
                <div>
                  <span className="text-ink">{name}</span>
                  {item.variantName && (
                    <span className="text-xs text-ink-soft ms-1">({item.variantName})</span>
                  )}
                  <span className="text-ink-soft ms-2 font-num tabular-nums">x{item.quantity}</span>
                </div>
                <span className="font-medium text-ink font-num tabular-nums">{item.totalPrice} EGP</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Summary */}
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
        <div className="flex justify-between text-sm text-ink-soft">
          <span>{t('cart.subtotal')}</span>
          <span className="font-num tabular-nums">{order.subtotal} EGP</span>
        </div>
        <div className="flex justify-between text-sm text-ink-soft">
          <span>{t('cart.deliveryFee')}</span>
          <span className="font-num tabular-nums">{order.deliveryFee} EGP</span>
        </div>
        {order.discount > 0 && (
          <div className="flex justify-between text-sm text-success">
            <span>{t('cart.discount')}</span>
            <span className="font-num tabular-nums">-{order.discount} EGP</span>
          </div>
        )}
        <div className="border-t border-line pt-2 flex justify-between font-bold font-display text-ink">
          <span>{t('cart.total')}</span>
          <span className="font-num tabular-nums">{order.total} EGP</span>
        </div>
      </div>
    </div>
  );
}

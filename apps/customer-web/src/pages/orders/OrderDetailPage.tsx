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
      return <CheckCircleIcon className="w-5 h-5 text-green-500" />;
    case 'cancelled':
    case 'failed':
    case 'vendor_rejected':
      return <XCircleIcon className="w-5 h-5 text-red-500" />;
    case 'in_transit':
    case 'picked_up':
      return <TruckIcon className="w-5 h-5 text-blue-500" />;
    default:
      return <ClockIcon className="w-5 h-5 text-gray-400" />;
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
          <div className="h-6 bg-gray-200 rounded w-1/3" />
          <div className="h-4 bg-gray-200 rounded w-1/2" />
          <div className="h-32 bg-gray-200 rounded-xl" />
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
          className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4 text-gray-600 rtl:rotate-180" />
        </button>
        <div>
          <h1 className="text-lg font-bold text-gray-900">
            {t('orders.orderNumber', { number: order.orderNumber })}
          </h1>
          <p className="text-sm text-gray-500">{order.vendorName}</p>
        </div>
      </div>

      {/* Status Timeline */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 mb-6">
        <div className="flex items-center gap-2 mb-4">
          {statusIcon(order.status)}
          <span className="font-semibold text-gray-900">
            {t(`orders.status.${order.status}`)}
          </span>
        </div>

        {!isCancelled && (
          <div className="flex items-center gap-1">
            {STATUS_FLOW.map((step, idx) => (
              <div
                key={step}
                className={`flex-1 h-1.5 rounded-full ${
                  idx <= currentStep ? 'bg-primary-500' : 'bg-gray-200'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Items */}
      <section className="mb-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase mb-3">
          {t('cart.items', { count: order.items.length })}
        </h2>
        <div className="bg-white rounded-xl border border-gray-100 divide-y divide-gray-100">
          {order.items.map((item) => {
            const name =
              i18n.language === 'ar' && item.productNameAr
                ? item.productNameAr
                : item.productName;
            return (
              <div key={item.id} className="p-3 flex justify-between">
                <div>
                  <span className="text-gray-900">{name}</span>
                  {item.variantName && (
                    <span className="text-xs text-gray-500 ms-1">({item.variantName})</span>
                  )}
                  <span className="text-gray-400 ms-2">x{item.quantity}</span>
                </div>
                <span className="font-medium text-gray-900">{item.totalPrice} EGP</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Summary */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 space-y-2">
        <div className="flex justify-between text-sm text-gray-600">
          <span>{t('cart.subtotal')}</span>
          <span>{order.subtotal} EGP</span>
        </div>
        <div className="flex justify-between text-sm text-gray-600">
          <span>{t('cart.deliveryFee')}</span>
          <span>{order.deliveryFee} EGP</span>
        </div>
        {order.discount > 0 && (
          <div className="flex justify-between text-sm text-green-600">
            <span>{t('cart.discount')}</span>
            <span>-{order.discount} EGP</span>
          </div>
        )}
        <div className="border-t pt-2 flex justify-between font-bold text-gray-900">
          <span>{t('cart.total')}</span>
          <span>{order.total} EGP</span>
        </div>
      </div>
    </div>
  );
}

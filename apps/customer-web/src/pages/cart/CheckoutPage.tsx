import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircleIcon, MapPinIcon } from '@heroicons/react/24/solid';
import { useCart } from '@/contexts/cart-context';
import { customersApi, type Address } from '@/api/customers.api';
import { ordersApi } from '@/api/orders.api';

type PaymentMethod = 'cash' | 'card' | 'wallet';

export default function CheckoutPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { cart, clearCart } = useCart();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [promoCode, setPromoCode] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);

  useEffect(() => {
    customersApi
      .getAddresses()
      .then(({ data }) => {
        setAddresses(data.data);
        const defaultAddr = data.data.find((a) => a.isDefault);
        if (defaultAddr) setSelectedAddressId(defaultAddr.id);
        else if (data.data.length > 0) setSelectedAddressId(data.data[0].id);
      })
      .catch(() => {});
  }, []);

  if (!cart || cart.items.length === 0) {
    navigate('/cart');
    return null;
  }

  async function handlePlaceOrder() {
    if (!selectedAddressId) return;
    setLoading(true);
    try {
      const { data } = await ordersApi.create({
        addressId: selectedAddressId,
        paymentMethod,
        promoCode: promoCode || undefined,
        notes: notes || undefined,
      });
      setOrderId(data.data.id);
      setOrderPlaced(true);
      await clearCart();
    } catch {
      // TODO: show error toast
    } finally {
      setLoading(false);
    }
  }

  if (orderPlaced) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <CheckCircleIcon className="w-20 h-20 text-green-500 mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-gray-900 mb-2">{t('checkout.orderPlaced')}</h2>
        <p className="text-gray-500 mb-8">{t('checkout.orderPlacedDesc')}</p>
        <button
          onClick={() => navigate(orderId ? `/orders/${orderId}` : '/orders')}
          className="bg-primary-500 text-white font-medium px-6 py-2.5 rounded-xl hover:bg-primary-600 transition-colors"
        >
          {t('orders.trackOrder')}
        </button>
      </div>
    );
  }

  const paymentMethods: { value: PaymentMethod; label: string }[] = [
    { value: 'cash', label: t('checkout.cash') },
    { value: 'card', label: t('checkout.card') },
    { value: 'wallet', label: t('checkout.wallet') },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <h1 className="text-xl font-bold text-gray-900 mb-6">{t('checkout.title')}</h1>

      {/* Delivery Address */}
      <section className="mb-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase mb-3">
          {t('checkout.deliveryAddress')}
        </h2>
        {addresses.length > 0 ? (
          <div className="space-y-2">
            {addresses.map((addr) => (
              <button
                key={addr.id}
                onClick={() => setSelectedAddressId(addr.id)}
                className={`w-full text-start p-3 rounded-xl border transition-colors flex items-start gap-3 ${
                  selectedAddressId === addr.id
                    ? 'border-primary-500 bg-primary-50'
                    : 'border-gray-200 bg-white hover:bg-gray-50'
                }`}
              >
                <MapPinIcon
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    selectedAddressId === addr.id ? 'text-primary-500' : 'text-gray-400'
                  }`}
                />
                <div>
                  <p className="font-medium text-gray-900 text-sm">{addr.label}</p>
                  <p className="text-xs text-gray-500">{addr.addressLine1}</p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <button
            onClick={() => navigate('/profile/addresses')}
            className="w-full p-3 rounded-xl border border-dashed border-gray-300 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
          >
            {t('checkout.addAddress')}
          </button>
        )}
      </section>

      {/* Payment Method */}
      <section className="mb-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase mb-3">
          {t('checkout.paymentMethod')}
        </h2>
        <div className="space-y-2">
          {paymentMethods.map((pm) => (
            <button
              key={pm.value}
              onClick={() => setPaymentMethod(pm.value)}
              className={`w-full text-start p-3 rounded-xl border transition-colors text-sm ${
                paymentMethod === pm.value
                  ? 'border-primary-500 bg-primary-50 font-medium'
                  : 'border-gray-200 bg-white hover:bg-gray-50'
              }`}
            >
              {pm.label}
            </button>
          ))}
        </div>
      </section>

      {/* Promo Code */}
      <section className="mb-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase mb-3">
          {t('checkout.promoCode')}
        </h2>
        <div className="flex gap-2">
          <input
            type="text"
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
            placeholder={t('checkout.promoCode')}
            className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 outline-none"
          />
          <button className="px-4 py-2.5 bg-gray-100 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-200 transition-colors">
            {t('checkout.apply')}
          </button>
        </div>
      </section>

      {/* Notes */}
      <section className="mb-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase mb-3">
          {t('checkout.notes')}
        </h2>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('checkout.notesPlaceholder')}
          rows={2}
          className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 outline-none resize-none"
        />
      </section>

      {/* Summary */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 space-y-2 mb-6">
        <div className="flex justify-between text-sm text-gray-600">
          <span>{t('cart.subtotal')}</span>
          <span>{cart.subtotal} EGP</span>
        </div>
        <div className="flex justify-between text-sm text-gray-600">
          <span>{t('cart.deliveryFee')}</span>
          <span>{cart.deliveryFee} EGP</span>
        </div>
        <div className="border-t pt-2 flex justify-between font-bold text-gray-900">
          <span>{t('cart.total')}</span>
          <span>{cart.total} EGP</span>
        </div>
      </div>

      {/* Place Order */}
      <button
        onClick={handlePlaceOrder}
        disabled={loading || !selectedAddressId}
        className="w-full bg-primary-500 text-white font-semibold py-3.5 rounded-2xl hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {loading ? (
          <span className="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
        ) : (
          t('checkout.placeOrder')
        )}
      </button>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircleIcon, MapPinIcon } from '@heroicons/react/24/solid';
import { BanknotesIcon, CreditCardIcon } from '@heroicons/react/24/outline';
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
        <div className="w-20 h-20 bg-success/10 rounded-full grid place-items-center mx-auto mb-4">
          <CheckCircleIcon className="w-12 h-12 text-success" />
        </div>
        <h2 className="text-2xl font-bold font-display text-ink mb-2">{t('checkout.orderPlaced')}</h2>
        <p className="text-ink-soft mb-8">{t('checkout.orderPlacedDesc')}</p>
        <button
          onClick={() => navigate(orderId ? `/orders/${orderId}` : '/orders')}
          className="bg-brand-500 text-white font-semibold px-6 py-2.5 rounded-xl hover:bg-brand-600 transition-colors shadow-lg shadow-brand-500/25"
        >
          {t('orders.trackOrder')}
        </button>
      </div>
    );
  }

  const paymentMethods: {
    value: PaymentMethod;
    label: string;
    Icon: typeof BanknotesIcon;
  }[] = [
    { value: 'cash', label: t('checkout.cash'), Icon: BanknotesIcon },
    { value: 'card', label: t('checkout.card'), Icon: CreditCardIcon },
    { value: 'wallet', label: t('checkout.wallet'), Icon: CreditCardIcon },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <h1 className="text-xl font-bold font-display text-ink mb-6">{t('checkout.title')}</h1>

      {/* Delivery Address */}
      <section className="bg-surface border border-line rounded-2xl p-4 mb-6">
        <h2 className="text-sm font-semibold font-display text-ink-soft uppercase mb-3">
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
                    ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/30'
                    : 'border-line bg-surface hover:bg-surface-sunken'
                }`}
              >
                <MapPinIcon
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    selectedAddressId === addr.id ? 'text-brand-500' : 'text-ink-soft'
                  }`}
                />
                <div>
                  <p className="font-medium text-ink text-sm">{addr.label}</p>
                  <p className="text-xs text-ink-soft">{addr.addressLine1}</p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <button
            onClick={() => navigate('/profile/addresses')}
            className="w-full p-3 rounded-xl border border-dashed border-line text-sm text-ink-soft hover:bg-surface-sunken transition-colors"
          >
            {t('checkout.addAddress')}
          </button>
        )}
      </section>

      {/* Payment Method */}
      <section className="bg-surface border border-line rounded-2xl p-4 mb-6">
        <h2 className="text-sm font-semibold font-display text-ink-soft uppercase mb-3">
          {t('checkout.paymentMethod')}
        </h2>
        <div className="space-y-2">
          {paymentMethods.map((pm) => (
            <button
              key={pm.value}
              onClick={() => setPaymentMethod(pm.value)}
              className={`w-full text-start p-3 rounded-xl border transition-colors text-sm flex items-center gap-3 ${
                paymentMethod === pm.value
                  ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/30 font-medium'
                  : 'border-line bg-surface hover:bg-surface-sunken'
              }`}
            >
              <pm.Icon
                className={`w-5 h-5 shrink-0 ${
                  paymentMethod === pm.value ? 'text-brand-500' : 'text-ink-soft'
                }`}
              />
              <span className="text-ink">{pm.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Promo Code */}
      <section className="bg-surface border border-line rounded-2xl p-4 mb-6">
        <h2 className="text-sm font-semibold font-display text-ink-soft uppercase mb-3">
          {t('checkout.promoCode')}
        </h2>
        <div className="flex gap-2">
          <input
            type="text"
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
            placeholder={t('checkout.promoCode')}
            className="flex-1 px-4 py-2.5 border border-line bg-surface-sunken text-ink rounded-xl text-sm focus:ring-2 focus:ring-brand-500 outline-none"
          />
          <button className="px-4 py-2.5 bg-surface-sunken text-ink rounded-xl text-sm font-medium hover:bg-brand-50 transition-colors">
            {t('checkout.apply')}
          </button>
        </div>
      </section>

      {/* Notes */}
      <section className="bg-surface border border-line rounded-2xl p-4 mb-6">
        <h2 className="text-sm font-semibold font-display text-ink-soft uppercase mb-3">
          {t('checkout.notes')}
        </h2>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('checkout.notesPlaceholder')}
          rows={2}
          className="w-full px-4 py-2.5 border border-line bg-surface-sunken text-ink rounded-xl text-sm focus:ring-2 focus:ring-brand-500 outline-none resize-none"
        />
      </section>

      {/* Summary */}
      <div className="bg-surface rounded-2xl border border-line p-4 space-y-2 mb-6">
        <div className="flex justify-between text-sm text-ink-soft">
          <span>{t('cart.subtotal')}</span>
          <span className="font-num tabular-nums">{cart.subtotal} EGP</span>
        </div>
        <div className="flex justify-between text-sm text-ink-soft">
          <span>{t('cart.deliveryFee')}</span>
          <span className="font-num tabular-nums">{cart.deliveryFee} EGP</span>
        </div>
        <div className="border-t border-line pt-2 flex justify-between font-bold font-display text-ink">
          <span>{t('cart.total')}</span>
          <span className="font-num tabular-nums">{cart.total} EGP</span>
        </div>
      </div>

      {/* Place Order */}
      <button
        onClick={handlePlaceOrder}
        disabled={loading || !selectedAddressId}
        className="w-full bg-brand-500 text-white font-semibold py-3.5 rounded-2xl hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-brand-500/25"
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

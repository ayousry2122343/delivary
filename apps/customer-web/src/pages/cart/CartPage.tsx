import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  TrashIcon,
  PlusIcon,
  MinusIcon,
  ShoppingCartIcon,
} from '@heroicons/react/24/outline';
import { useCart } from '@/contexts/cart-context';
import { useAuth } from '@/contexts/auth-context';

export default function CartPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { cart, loading, fetchCart, updateItem, removeItem, clearCart } = useCart();
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated) fetchCart();
  }, [isAuthenticated, fetchCart]);

  if (!isAuthenticated) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <div className="w-20 h-20 bg-brand-500/10 rounded-full grid place-items-center mx-auto mb-4">
          <ShoppingCartIcon className="w-10 h-10 text-brand-500" />
        </div>
        <h2 className="text-xl font-display font-bold text-ink mb-2">{t('cart.empty')}</h2>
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

  if (loading && !cart) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-line bg-surface p-4 flex gap-3">
            <div className="w-16 h-16 bg-surface-sunken animate-pulse rounded-xl" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-surface-sunken animate-pulse rounded w-1/2" />
              <div className="h-3 bg-surface-sunken animate-pulse rounded w-1/4" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <div className="w-20 h-20 bg-brand-500/10 rounded-full grid place-items-center mx-auto mb-4">
          <ShoppingCartIcon className="w-10 h-10 text-brand-500" />
        </div>
        <h2 className="text-xl font-display font-bold text-ink mb-2">{t('cart.empty')}</h2>
        <p className="text-ink-soft mb-6">{t('cart.emptyDesc')}</p>
        <Link
          to="/vendors"
          className="inline-block bg-brand-500 text-white font-semibold px-6 py-2.5 rounded-xl hover:bg-brand-600 transition-colors shadow-lg shadow-brand-500/25"
        >
          {t('cart.browseRestaurants')}
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-display font-bold text-ink">{t('cart.title')}</h1>
        <button
          onClick={clearCart}
          className="text-sm text-danger hover:opacity-80 transition-opacity"
        >
          {t('cart.clear')}
        </button>
      </div>

      {/* Vendor Name */}
      {cart.vendorName && (
        <p className="text-sm text-ink-soft mb-4">{cart.vendorName}</p>
      )}

      {/* Items */}
      <div className="space-y-3 mb-6">
        {cart.items.map((item) => {
          const name =
            i18n.language === 'ar' && item.productNameAr ? item.productNameAr : item.productName;
          return (
            <div
              key={item.id}
              className="rounded-2xl border border-line bg-surface p-3 flex gap-3"
            >
              {item.productImageUrl && (
                <img
                  src={item.productImageUrl}
                  alt={name}
                  className="w-16 h-16 rounded-xl object-cover shrink-0"
                />
              )}
              <div className="flex-1 min-w-0">
                <h3 className="font-display font-medium text-ink truncate">{name}</h3>
                {item.variantName && (
                  <p className="text-xs text-ink-soft">{item.variantName}</p>
                )}
                {item.modifiers.length > 0 && (
                  <p className="text-xs text-ink-soft">
                    {item.modifiers.map((m) => m.name).join(', ')}
                  </p>
                )}
                <div className="flex items-center justify-between mt-2">
                  <span className="font-semibold text-brand-600">
                    <span className="font-num tabular-nums">{item.totalPrice}</span> EGP
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        item.quantity <= 1
                          ? removeItem(item.id)
                          : updateItem(item.id, item.quantity - 1)
                      }
                      className="w-7 h-7 rounded-lg border border-line flex items-center justify-center text-ink-soft hover:bg-surface-sunken hover:text-danger transition-colors"
                    >
                      {item.quantity <= 1 ? (
                        <TrashIcon className="w-4 h-4" />
                      ) : (
                        <MinusIcon className="w-4 h-4" />
                      )}
                    </button>
                    <span className="text-sm font-num tabular-nums font-medium w-5 text-center text-ink">{item.quantity}</span>
                    <button
                      onClick={() => updateItem(item.id, item.quantity + 1)}
                      className="w-7 h-7 rounded-lg bg-brand-500 text-white flex items-center justify-center hover:bg-brand-600 transition-colors"
                    >
                      <PlusIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Summary */}
      <div className="bg-surface-sunken rounded-2xl border border-line p-4 space-y-2 mb-6">
        <div className="flex justify-between text-sm text-ink-soft">
          <span>{t('cart.subtotal')}</span>
          <span><span className="font-num tabular-nums">{cart.subtotal}</span> EGP</span>
        </div>
        <div className="flex justify-between text-sm text-ink-soft">
          <span>{t('cart.deliveryFee')}</span>
          <span><span className="font-num tabular-nums">{cart.deliveryFee}</span> EGP</span>
        </div>
        <div className="border-t border-line pt-2 flex justify-between font-display font-bold text-ink">
          <span>{t('cart.total')}</span>
          <span><span className="font-num tabular-nums">{cart.total}</span> EGP</span>
        </div>
      </div>

      {/* Checkout Button */}
      <button
        onClick={() => navigate('/checkout')}
        className="w-full justify-center bg-brand-500 text-white font-semibold py-3.5 rounded-2xl hover:bg-brand-600 transition-colors shadow-lg shadow-brand-500/25"
      >
        {t('cart.checkout')}
      </button>
    </div>
  );
}

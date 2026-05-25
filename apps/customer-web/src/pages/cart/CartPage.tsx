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
        <ShoppingCartIcon className="w-16 h-16 text-gray-300 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">{t('cart.empty')}</h2>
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

  if (loading && !cart) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="bg-white rounded-xl p-4 animate-pulse flex gap-3">
            <div className="w-16 h-16 bg-gray-200 rounded-xl" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-gray-200 rounded w-1/2" />
              <div className="h-3 bg-gray-200 rounded w-1/4" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <ShoppingCartIcon className="w-16 h-16 text-gray-300 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">{t('cart.empty')}</h2>
        <p className="text-gray-500 mb-6">{t('cart.emptyDesc')}</p>
        <Link
          to="/vendors"
          className="inline-block bg-primary-500 text-white font-medium px-6 py-2.5 rounded-xl hover:bg-primary-600 transition-colors"
        >
          {t('cart.browseRestaurants')}
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-900">{t('cart.title')}</h1>
        <button
          onClick={clearCart}
          className="text-sm text-red-500 hover:text-red-600 transition-colors"
        >
          {t('cart.clear')}
        </button>
      </div>

      {/* Vendor Name */}
      {cart.vendorName && (
        <p className="text-sm text-gray-500 mb-4">{cart.vendorName}</p>
      )}

      {/* Items */}
      <div className="space-y-3 mb-6">
        {cart.items.map((item) => {
          const name =
            i18n.language === 'ar' && item.productNameAr ? item.productNameAr : item.productName;
          return (
            <div
              key={item.id}
              className="bg-white rounded-xl border border-gray-100 p-3 flex gap-3"
            >
              {item.productImageUrl && (
                <img
                  src={item.productImageUrl}
                  alt={name}
                  className="w-16 h-16 rounded-xl object-cover shrink-0"
                />
              )}
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-gray-900 truncate">{name}</h3>
                {item.variantName && (
                  <p className="text-xs text-gray-500">{item.variantName}</p>
                )}
                {item.modifiers.length > 0 && (
                  <p className="text-xs text-gray-400">
                    {item.modifiers.map((m) => m.name).join(', ')}
                  </p>
                )}
                <div className="flex items-center justify-between mt-2">
                  <span className="font-semibold text-primary-600">
                    {item.totalPrice} EGP
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        item.quantity <= 1
                          ? removeItem(item.id)
                          : updateItem(item.id, item.quantity - 1)
                      }
                      className="w-7 h-7 rounded-lg border border-gray-200 flex items-center justify-center hover:bg-gray-50"
                    >
                      {item.quantity <= 1 ? (
                        <TrashIcon className="w-4 h-4 text-red-400" />
                      ) : (
                        <MinusIcon className="w-4 h-4" />
                      )}
                    </button>
                    <span className="text-sm font-medium w-5 text-center">{item.quantity}</span>
                    <button
                      onClick={() => updateItem(item.id, item.quantity + 1)}
                      className="w-7 h-7 rounded-lg bg-primary-500 text-white flex items-center justify-center hover:bg-primary-600"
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

      {/* Checkout Button */}
      <button
        onClick={() => navigate('/checkout')}
        className="w-full bg-primary-500 text-white font-semibold py-3.5 rounded-2xl hover:bg-primary-600 transition-colors"
      >
        {t('cart.checkout')}
      </button>
    </div>
  );
}

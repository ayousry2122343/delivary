import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeftIcon,
  ClockIcon,
  ShoppingCartIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/24/solid';
import { vendorsApi, type VendorDetail, type Product } from '@/api/vendors.api';
import { useCart } from '@/contexts/cart-context';
import { useAuth } from '@/contexts/auth-context';

export default function VendorDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { addItem, itemCount } = useCart();
  const { isAuthenticated } = useAuth();

  const [vendor, setVendor] = useState<VendorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [menuSearch, setMenuSearch] = useState('');

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    vendorsApi
      .getBySlug(slug)
      .then(({ data }) => {
        setVendor(data.data);
        if (data.data.categories.length > 0) {
          setActiveCategory(data.data.categories[0].id);
        }
      })
      .catch(() => navigate('/vendors'))
      .finally(() => setLoading(false));
  }, [slug, navigate]);

  if (loading || !vendor) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-6">
        <div className="animate-pulse space-y-4">
          <div className="h-48 bg-surface-sunken rounded-2xl" />
          <div className="h-6 bg-surface-sunken rounded w-1/3" />
          <div className="h-4 bg-surface-sunken rounded w-1/2" />
        </div>
      </div>
    );
  }

  const name = i18n.language === 'ar' && vendor.nameAr ? vendor.nameAr : vendor.name;
  const desc = i18n.language === 'ar' && vendor.descriptionAr ? vendor.descriptionAr : vendor.description;

  const filteredCategories = vendor.categories
    .map((cat) => ({
      ...cat,
      products: cat.products.filter((p) => {
        if (!menuSearch) return true;
        const q = menuSearch.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          (p.nameAr?.toLowerCase().includes(q) ?? false)
        );
      }),
    }))
    .filter((cat) => cat.products.length > 0);

  async function handleAddToCart(product: Product) {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    await addItem({ productId: product.id, quantity: 1 });
  }

  function getProductName(p: Product) {
    return i18n.language === 'ar' && p.nameAr ? p.nameAr : p.name;
  }

  function getProductDesc(p: Product) {
    return i18n.language === 'ar' && p.descriptionAr ? p.descriptionAr : p.description;
  }

  function getCategoryName(cat: { name: string; nameAr: string | null }) {
    return i18n.language === 'ar' && cat.nameAr ? cat.nameAr : cat.name;
  }

  return (
    <div className="max-w-5xl mx-auto">
      {/* Hero */}
      <div className="relative h-48 sm:h-64 bg-surface-sunken">
        {vendor.coverUrl ? (
          <img src={vendor.coverUrl} alt={name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-brand-400 to-brand-600" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        <button
          onClick={() => navigate(-1)}
          className="absolute top-4 start-4 w-10 h-10 bg-surface/85 backdrop-blur-md border border-line rounded-full flex items-center justify-center shadow"
        >
          <ArrowLeftIcon className="w-5 h-5 text-ink rtl:rotate-180" />
        </button>
      </div>

      <div className="px-4 -mt-6 relative z-10">
        {/* Info Card */}
        <div className="bg-surface rounded-2xl shadow-sm border border-line p-4 mb-4">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-xl font-bold font-display text-ink">{name}</h1>
              {desc && <p className="text-sm text-ink-soft mt-1">{desc}</p>}
            </div>
            {vendor.logoUrl && (
              <img src={vendor.logoUrl} alt="" className="w-14 h-14 rounded-xl border border-line object-cover" />
            )}
          </div>
          <div className="flex items-center gap-4 mt-3 text-sm text-ink-soft">
            {vendor.rating != null && (
              <span className="flex items-center gap-1">
                <StarIcon className="w-4 h-4 text-saffron" />
                <span className="font-num tabular-nums">{vendor.rating.toFixed(1)} ({vendor.reviewCount})</span>
              </span>
            )}
            {vendor.estimatedDeliveryMin != null && (
              <span className="flex items-center gap-1">
                <ClockIcon className="w-4 h-4" />
                <span className="font-num tabular-nums">{vendor.estimatedDeliveryMin}-{vendor.estimatedDeliveryMax}</span> min
              </span>
            )}
            <span>
              {vendor.deliveryFee === 0
                ? t('vendor.freeDelivery')
                : t('vendor.deliveryFee', { fee: `${vendor.deliveryFee} EGP` })}
            </span>
          </div>
        </div>

        {/* Menu Search */}
        <input
          type="text"
          value={menuSearch}
          onChange={(e) => setMenuSearch(e.target.value)}
          placeholder={t('vendor.searchPlaceholder')}
          className="w-full px-4 py-2.5 bg-surface-sunken border border-line rounded-xl text-sm text-ink focus:ring-2 focus:ring-brand-500 outline-none mb-4"
        />

        {/* Category Tabs */}
        {vendor.categories.length > 1 && (
          <div className="sticky top-0 z-20 -mx-4 px-4 mb-4 bg-surface/85 backdrop-blur-md border-b border-line">
            <div className="flex gap-1 overflow-x-auto py-2 no-scrollbar">
              {vendor.categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`relative px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                    activeCategory === cat.id
                      ? 'text-brand-500'
                      : 'text-ink-soft'
                  }`}
                >
                  {getCategoryName(cat)}
                  {activeCategory === cat.id && (
                    <span className="absolute start-0 end-0 bottom-0 h-0.5 rounded-full bg-brand-500" />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Menu Items */}
        <div className="space-y-6 pb-24">
          {filteredCategories.map((cat) => (
            <section key={cat.id} id={`cat-${cat.id}`}>
              <h2 className="text-lg font-semibold font-display text-ink mb-3">{getCategoryName(cat)}</h2>
              <div className="space-y-3">
                {cat.products.map((product) => (
                  <div
                    key={product.id}
                    className="bg-surface rounded-2xl border border-line p-3 flex gap-3 hover:shadow-xl hover:shadow-black/10 hover:-translate-y-0.5 transition-all"
                  >
                    {product.imageUrl && (
                      <img
                        src={product.imageUrl}
                        alt={getProductName(product)}
                        className="w-20 h-20 rounded-xl object-cover shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium font-display text-ink">{getProductName(product)}</h3>
                      {getProductDesc(product) && (
                        <p className="text-xs text-ink-soft mt-0.5 line-clamp-2">
                          {getProductDesc(product)}
                        </p>
                      )}
                      <div className="flex items-center justify-between mt-2">
                        <span className="font-semibold text-brand-600">
                          <span className="font-num tabular-nums">{product.price}</span> EGP
                        </span>
                        <button
                          onClick={() => handleAddToCart(product)}
                          disabled={!product.isAvailable}
                          className="w-8 h-8 bg-brand-500 text-white rounded-full flex items-center justify-center hover:bg-brand-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-lg shadow-brand-500/25"
                        >
                          <PlusIcon className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      {/* Floating Cart Bar */}
      {itemCount > 0 && (
        <div className="fixed bottom-20 sm:bottom-6 inset-x-0 px-4 z-40">
          <div className="w-full max-w-5xl mx-auto bg-surface/70 backdrop-blur-md border border-line rounded-2xl p-2 shadow-lg shadow-black/10">
            <button
              onClick={() => navigate('/cart')}
              className="w-full bg-brand-500 text-white font-semibold py-3.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-brand-500/25 hover:bg-brand-600 transition-colors"
            >
              <ShoppingCartIcon className="w-5 h-5" />
              {t('cart.checkout')} (<span className="font-num tabular-nums">{itemCount}</span>)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

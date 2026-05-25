import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MagnifyingGlassIcon, StarIcon } from '@heroicons/react/24/solid';
import { vendorsApi, type Vendor } from '@/api/vendors.api';

const TYPE_TABS = [
  { key: 'all', label: 'All' },
  { key: 'restaurant', label: 'Food' },
  { key: 'grocery', label: 'Grocery' },
  { key: 'pharmacy', label: 'Pharmacy' },
  { key: 'parcel', label: 'Parcels' },
];

export default function VendorsPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const activeType = searchParams.get('type') || 'all';

  useEffect(() => {
    setLoading(true);
    vendorsApi
      .list({
        type: activeType === 'all' ? undefined : activeType,
        search: search || undefined,
        page,
        limit: 12,
      })
      .then(({ data }) => {
        setVendors(data.data);
        setTotal(data.meta.total);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [activeType, search, page]);

  function selectType(type: string) {
    setPage(1);
    if (type === 'all') {
      searchParams.delete('type');
    } else {
      searchParams.set('type', type);
    }
    setSearchParams(searchParams);
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {/* Search */}
      <div className="relative mb-4">
        <MagnifyingGlassIcon className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder={t('nav.search')}
          className="w-full ps-12 pe-4 py-3 bg-white border border-gray-200 rounded-xl text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
        />
      </div>

      {/* Type Tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1 no-scrollbar">
        {TYPE_TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => selectType(tab.key)}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
              activeType === tab.key
                ? 'bg-primary-500 text-white'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {tab.key === 'all' ? tab.label : t(`home.${tab.key === 'restaurant' ? 'food' : tab.key}`)}
          </button>
        ))}
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-gray-100 overflow-hidden animate-pulse">
              <div className="h-36 bg-gray-200" />
              <div className="p-3 space-y-2">
                <div className="h-4 bg-gray-200 rounded w-3/4" />
                <div className="h-3 bg-gray-200 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : vendors.length > 0 ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {vendors.map((vendor) => {
              const name = i18n.language === 'ar' && vendor.nameAr ? vendor.nameAr : vendor.name;
              const deliveryText =
                vendor.deliveryFee === 0
                  ? t('vendor.freeDelivery')
                  : t('vendor.deliveryFee', { fee: `${vendor.deliveryFee} EGP` });

              return (
                <Link
                  key={vendor.id}
                  to={`/vendors/${vendor.slug}`}
                  className="bg-white rounded-2xl border border-gray-100 overflow-hidden hover:shadow-md transition-shadow"
                >
                  <div className="h-36 bg-gray-100 relative">
                    {vendor.coverUrl ? (
                      <img src={vendor.coverUrl} alt={name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-4xl text-gray-300">
                        🍽️
                      </div>
                    )}
                    {!vendor.isOpen && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <span className="text-white font-semibold text-sm bg-black/60 px-3 py-1 rounded-full">
                          {t('vendor.closed')}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <h3 className="font-semibold text-gray-900 truncate">{name}</h3>
                    <div className="flex items-center gap-2 mt-1 text-sm text-gray-500 flex-wrap">
                      {vendor.rating != null && (
                        <span className="flex items-center gap-0.5">
                          <StarIcon className="w-4 h-4 text-yellow-400" />
                          {vendor.rating.toFixed(1)}
                        </span>
                      )}
                      <span>{deliveryText}</span>
                      {vendor.estimatedDeliveryMin != null && vendor.estimatedDeliveryMax != null && (
                        <span>
                          {t('vendor.estimatedTime', {
                            min: vendor.estimatedDeliveryMin,
                            max: vendor.estimatedDeliveryMax,
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Load More */}
          {vendors.length < total && (
            <div className="text-center mt-6">
              <button
                onClick={() => setPage((p) => p + 1)}
                className="px-6 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
              >
                {t('common.seeAll')}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-16">
          <p className="text-gray-500">{t('vendor.noResults')}</p>
        </div>
      )}
    </div>
  );
}

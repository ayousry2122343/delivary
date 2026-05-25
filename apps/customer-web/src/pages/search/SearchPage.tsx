import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/24/solid';
import { searchApi, type SearchResults } from '@/api/search.api';

export default function SearchPage() {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setResults(null);
      return;
    }
    debounceRef.current = setTimeout(() => {
      setLoading(true);
      searchApi
        .search(query, { limit: 10 })
        .then(({ data }) => setResults(data.data))
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {/* Search Input */}
      <div className="relative mb-6">
        <MagnifyingGlassIcon className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('nav.search')}
          className="w-full ps-12 pe-10 py-3.5 bg-white border border-gray-200 rounded-2xl text-base focus:ring-2 focus:ring-primary-500 outline-none transition-all"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute end-3 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-600"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        )}
      </div>

      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl p-4 animate-pulse flex gap-3">
              <div className="w-14 h-14 bg-gray-200 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-gray-200 rounded w-1/2" />
                <div className="h-3 bg-gray-200 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && results && (
        <div className="space-y-6">
          {/* Vendors */}
          {results.vendors.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold text-gray-500 uppercase mb-3">
                {t('home.food')}
              </h2>
              <div className="space-y-2">
                {results.vendors.map((v) => (
                  <Link
                    key={v.id}
                    to={`/vendors/${v.slug}`}
                    className="bg-white rounded-xl p-3 flex gap-3 hover:bg-gray-50 transition-colors border border-gray-100"
                  >
                    <div className="w-14 h-14 bg-gray-100 rounded-xl flex items-center justify-center shrink-0">
                      {v.logoUrl ? (
                        <img src={v.logoUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                      ) : (
                        <span className="text-2xl">🍽️</span>
                      )}
                    </div>
                    <div>
                      <h3 className="font-medium text-gray-900">
                        {i18n.language === 'ar' && v.nameAr ? v.nameAr : v.name}
                      </h3>
                      <div className="flex items-center gap-2 text-sm text-gray-500 mt-0.5">
                        {v.rating != null && (
                          <span className="flex items-center gap-0.5">
                            <StarIcon className="w-3.5 h-3.5 text-yellow-400" />
                            {v.rating.toFixed(1)}
                          </span>
                        )}
                        <span>{v.type}</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Products */}
          {results.products.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold text-gray-500 uppercase mb-3">
                Products
              </h2>
              <div className="space-y-2">
                {results.products.map((p) => (
                  <Link
                    key={p.id}
                    to={`/vendors/${p.vendorSlug}`}
                    className="bg-white rounded-xl p-3 flex gap-3 hover:bg-gray-50 transition-colors border border-gray-100"
                  >
                    <div className="w-14 h-14 bg-gray-100 rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-2xl">🛍️</span>
                      )}
                    </div>
                    <div>
                      <h3 className="font-medium text-gray-900">
                        {i18n.language === 'ar' && p.nameAr ? p.nameAr : p.name}
                      </h3>
                      <p className="text-sm text-gray-500">{p.vendorName}</p>
                      <span className="text-sm font-semibold text-primary-600">{p.price} EGP</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.vendors.length === 0 && results.products.length === 0 && (
            <div className="text-center py-16 text-gray-500">{t('common.noResults')}</div>
          )}
        </div>
      )}

      {!loading && !results && (
        <div className="text-center py-16 text-gray-400">
          <MagnifyingGlassIcon className="w-12 h-12 mx-auto mb-3" />
          <p>{t('nav.search')}</p>
        </div>
      )}
    </div>
  );
}

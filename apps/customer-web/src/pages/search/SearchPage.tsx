import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MagnifyingGlassIcon,
  XMarkIcon,
  BuildingStorefrontIcon,
  ShoppingBagIcon,
  FaceFrownIcon,
} from '@heroicons/react/24/outline';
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
        <MagnifyingGlassIcon className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-brand-500" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('nav.search')}
          className="w-full ps-12 pe-10 py-3.5 bg-surface border border-line rounded-2xl text-base text-ink focus:ring-2 focus:ring-brand-500 outline-none transition-all"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute end-3 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-ink-soft hover:text-ink"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        )}
      </div>

      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-line bg-surface p-4 animate-pulse flex gap-3">
              <div className="w-14 h-14 bg-surface-sunken rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-surface-sunken rounded w-1/2" />
                <div className="h-3 bg-surface-sunken rounded w-1/3" />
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
              <h2 className="text-sm font-display font-semibold text-ink-soft uppercase mb-3">
                {t('home.food')}
              </h2>
              <div className="space-y-2">
                {results.vendors.map((v) => (
                  <Link
                    key={v.id}
                    to={`/vendors/${v.slug}`}
                    className="rounded-2xl border border-line bg-surface p-3 flex gap-3 hover:bg-surface-sunken transition-colors"
                  >
                    <div className="w-14 h-14 bg-surface-sunken rounded-xl flex items-center justify-center shrink-0">
                      {v.logoUrl ? (
                        <img src={v.logoUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                      ) : (
                        <BuildingStorefrontIcon className="w-7 h-7 text-ink-soft" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-display font-medium text-ink">
                        {i18n.language === 'ar' && v.nameAr ? v.nameAr : v.name}
                      </h3>
                      <div className="flex items-center gap-2 text-sm text-ink-soft mt-0.5">
                        {v.rating != null && (
                          <span className="flex items-center gap-0.5 text-saffron">
                            <StarIcon className="w-3.5 h-3.5 text-saffron" />
                            <span className="font-num tabular-nums">{v.rating.toFixed(1)}</span>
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
              <h2 className="text-sm font-display font-semibold text-ink-soft uppercase mb-3">
                Products
              </h2>
              <div className="space-y-2">
                {results.products.map((p) => (
                  <Link
                    key={p.id}
                    to={`/vendors/${p.vendorSlug}`}
                    className="rounded-2xl border border-line bg-surface p-3 flex gap-3 hover:bg-surface-sunken transition-colors"
                  >
                    <div className="w-14 h-14 bg-surface-sunken rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <ShoppingBagIcon className="w-7 h-7 text-ink-soft" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-display font-medium text-ink">
                        {i18n.language === 'ar' && p.nameAr ? p.nameAr : p.name}
                      </h3>
                      <p className="text-sm text-ink-soft">{p.vendorName}</p>
                      <span className="text-sm font-semibold text-brand-500">
                        <span className="font-num tabular-nums">{p.price}</span> EGP
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.vendors.length === 0 && results.products.length === 0 && (
            <div className="text-center py-16">
              <div className="w-20 h-20 bg-brand-500/10 rounded-full grid place-items-center mx-auto mb-4">
                <FaceFrownIcon className="w-10 h-10 text-brand-500" />
              </div>
              <p className="font-display font-bold text-ink">{t('common.noResults')}</p>
            </div>
          )}
        </div>
      )}

      {!loading && !results && (
        <div className="text-center py-16">
          <div className="w-20 h-20 bg-brand-500/10 rounded-full grid place-items-center mx-auto mb-4">
            <MagnifyingGlassIcon className="w-10 h-10 text-brand-500" />
          </div>
          <p className="font-display font-bold text-ink">{t('nav.search')}</p>
        </div>
      )}
    </div>
  );
}

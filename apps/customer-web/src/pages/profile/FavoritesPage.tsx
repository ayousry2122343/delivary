import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeftIcon, TrashIcon, BuildingStorefrontIcon } from '@heroicons/react/24/outline';
import { HeartIcon } from '@heroicons/react/24/solid';
import { customersApi, type FavoriteVendor } from '@/api/customers.api';

export default function FavoritesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [favorites, setFavorites] = useState<FavoriteVendor[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    customersApi
      .getFavorites()
      .then(({ data }) => setFavorites(data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleRemove(vendorId: string) {
    try {
      await customersApi.removeFavorite(vendorId);
      setFavorites((prev) => prev.filter((f) => f.vendorId !== vendorId));
    } catch {
      // ignore
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate('/profile')}
          className="w-9 h-9 rounded-full bg-surface-sunken flex items-center justify-center hover:bg-line transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4 text-ink-soft rtl:rotate-180" />
        </button>
        <h1 className="text-lg font-display font-bold text-ink">{t('profile.favorites')}</h1>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-line bg-surface p-4 animate-pulse flex gap-3">
              <div className="w-14 h-14 bg-surface-sunken rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-surface-sunken rounded w-1/2" />
                <div className="h-3 bg-surface-sunken rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : favorites.length > 0 ? (
        <div className="space-y-3">
          {favorites.map((fav) => (
            <div
              key={fav.id}
              className="rounded-2xl border border-line bg-surface p-3 flex items-center gap-3 hover:shadow-xl hover:shadow-black/10 hover:-translate-y-0.5 transition-all"
            >
              <Link to={`/vendors/${fav.vendorSlug}`} className="flex items-center gap-3 flex-1 min-w-0">
                <div className="relative w-14 h-14 bg-surface-sunken rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
                  {fav.vendorLogoUrl ? (
                    <img src={fav.vendorLogoUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <BuildingStorefrontIcon className="w-7 h-7 text-ink-soft" />
                  )}
                  <HeartIcon className="absolute top-1 end-1 w-4 h-4 text-brand-500 drop-shadow" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display font-semibold text-ink truncate">{fav.vendorName}</h3>
                  <p className="text-sm text-ink-soft capitalize">{fav.vendorType}</p>
                </div>
              </Link>
              <button
                onClick={() => handleRemove(fav.vendorId)}
                className="w-8 h-8 rounded-lg hover:bg-danger/10 flex items-center justify-center transition-colors shrink-0"
              >
                <TrashIcon className="w-4 h-4 text-danger" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <div className="w-20 h-20 bg-brand-500/10 rounded-full grid place-items-center mx-auto mb-4">
            <HeartIcon className="w-10 h-10 text-brand-500" />
          </div>
          <p className="text-ink-soft">{t('profile.noFavorites')}</p>
        </div>
      )}
    </div>
  );
}

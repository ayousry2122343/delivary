import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeftIcon, HeartIcon, TrashIcon } from '@heroicons/react/24/outline';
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
          className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200"
        >
          <ArrowLeftIcon className="w-4 h-4 text-gray-600 rtl:rotate-180" />
        </button>
        <h1 className="text-lg font-bold text-gray-900">{t('profile.favorites')}</h1>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl p-4 animate-pulse flex gap-3">
              <div className="w-14 h-14 bg-gray-200 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-gray-200 rounded w-1/2" />
                <div className="h-3 bg-gray-200 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : favorites.length > 0 ? (
        <div className="space-y-3">
          {favorites.map((fav) => (
            <div
              key={fav.id}
              className="bg-white rounded-xl border border-gray-100 p-3 flex items-center gap-3"
            >
              <Link to={`/vendors/${fav.vendorSlug}`} className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-14 h-14 bg-gray-100 rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
                  {fav.vendorLogoUrl ? (
                    <img src={fav.vendorLogoUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-2xl">🍽️</span>
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="font-medium text-gray-900 truncate">{fav.vendorName}</h3>
                  <p className="text-sm text-gray-500 capitalize">{fav.vendorType}</p>
                </div>
              </Link>
              <button
                onClick={() => handleRemove(fav.vendorId)}
                className="w-8 h-8 rounded-lg hover:bg-red-50 flex items-center justify-center transition-colors shrink-0"
              >
                <TrashIcon className="w-4 h-4 text-red-400" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <HeartIcon className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">{t('profile.noFavorites')}</p>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { settingsApi, type VendorProfile } from '../../api/settings.api';
import { useAuth } from '../../contexts/auth-context';

export default function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { logout } = useAuth();
  const [profile, setProfile] = useState<VendorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ minOrderAmount: '', deliveryFee: '', avgDeliveryTime: '' });

  useEffect(() => {
    settingsApi.getProfile().then((res) => {
      const p = res.data.data;
      setProfile(p);
      setForm({
        minOrderAmount: String(p.minOrderAmount),
        deliveryFee: String(p.deliveryFee),
        avgDeliveryTime: String(p.avgDeliveryTime),
      });
    }).finally(() => setLoading(false));
  }, []);

  const handleToggleOpen = async () => {
    if (!profile) return;
    const newState = !profile.isOpen;
    await settingsApi.toggleOpen(newState);
    setProfile((p) => p ? { ...p, isOpen: newState } : p);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await settingsApi.updateProfile({
        minOrderAmount: parseFloat(form.minOrderAmount),
        deliveryFee: parseFloat(form.deliveryFee),
        avgDeliveryTime: parseInt(form.avgDeliveryTime),
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="animate-pulse space-y-4"><div className="h-8 bg-gray-200 rounded w-48" /><div className="h-64 bg-gray-200 rounded" /></div>;
  if (!profile) return null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('settings.title')}</h1>

      {/* Store status toggle */}
      <div className="bg-white rounded-xl p-4 shadow-sm flex items-center justify-between">
        <div>
          <p className="font-medium text-gray-900">{t('settings.storeStatus')}</p>
          <p className="text-sm text-gray-500">
            {profile.isOpen ? t('settings.currentlyOpen') : t('settings.currentlyClosed')}
          </p>
        </div>
        <button
          onClick={handleToggleOpen}
          className={`relative w-14 h-7 rounded-full transition-colors ${profile.isOpen ? 'bg-emerald-500' : 'bg-gray-300'}`}
        >
          <span className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform ${profile.isOpen ? 'start-7' : 'start-0.5'}`} />
        </button>
      </div>

      {/* Delivery settings */}
      <form onSubmit={handleSave} className="bg-white rounded-xl p-4 shadow-sm space-y-4">
        <h2 className="font-semibold text-gray-900">{t('settings.deliverySettings')}</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm text-gray-600 mb-1">{t('settings.minOrder')}</label>
            <input
              type="number"
              step="0.01"
              value={form.minOrderAmount}
              onChange={(e) => setForm((f) => ({ ...f, minOrderAmount: e.target.value }))}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">{t('settings.deliveryFee')}</label>
            <input
              type="number"
              step="0.01"
              value={form.deliveryFee}
              onChange={(e) => setForm((f) => ({ ...f, deliveryFee: e.target.value }))}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">{t('settings.avgDeliveryTime')}</label>
            <input
              type="number"
              value={form.avgDeliveryTime}
              onChange={(e) => setForm((f) => ({ ...f, avgDeliveryTime: e.target.value }))}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
        </div>

        <button type="submit" disabled={saving} className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50">
          {saving ? t('common.saving') : t('common.save')}
        </button>
      </form>

      {/* Language & Logout */}
      <div className="bg-white rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-gray-700">{t('settings.language')}</span>
          <button
            onClick={() => i18n.changeLanguage(i18n.language === 'ar' ? 'en' : 'ar')}
            className="text-sm text-emerald-600 hover:text-emerald-700"
          >
            {i18n.language === 'ar' ? 'English' : 'عربي'}
          </button>
        </div>
        <hr />
        <button onClick={logout} className="text-red-600 text-sm font-medium hover:text-red-700">
          {t('settings.logout')}
        </button>
      </div>
    </div>
  );
}

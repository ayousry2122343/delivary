import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { settingsApi, type VendorProfile, type BusinessHours } from '../../api/settings.api';
import { useAuth } from '../../contexts/auth-context';

const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

type DayState = { openTime: string; closeTime: string; isClosed: boolean };

export default function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { logout } = useAuth();
  const [profile, setProfile] = useState<VendorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingHours, setSavingHours] = useState(false);
  const [form, setForm] = useState({ name: '', nameAr: '', phone: '', email: '', description: '' });
  const [hours, setHours] = useState<Record<string, DayState>>({});

  useEffect(() => {
    Promise.all([
      settingsApi.getProfile(),
      settingsApi.getBusinessHours().catch(() => [] as BusinessHours[]),
    ])
      .then(([p, hrs]) => {
        setProfile(p);
        setForm({
          name: p.name,
          nameAr: p.nameAr,
          phone: p.phone,
          email: p.email ?? '',
          description: p.description ?? '',
        });
        const map: Record<string, DayState> = {};
        for (const d of DAYS) map[d] = { openTime: '09:00', closeTime: '23:00', isClosed: true };
        for (const h of hrs) map[h.day] = { openTime: h.openTime, closeTime: h.closeTime, isClosed: h.isClosed };
        setHours(map);
      })
      .finally(() => setLoading(false));
  }, []);

  const setDay = (day: string, patch: Partial<DayState>) =>
    setHours((prev) => ({ ...prev, [day]: { ...prev[day], ...patch } }));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await settingsApi.updateProfile({
        name: form.name,
        nameAr: form.nameAr,
        phone: form.phone,
        email: form.email,
        description: form.description,
      });
      setProfile(updated);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveHours = async () => {
    setSavingHours(true);
    try {
      const payload: BusinessHours[] = DAYS.filter((d) => !hours[d].isClosed).map((d) => ({
        day: d,
        openTime: hours[d].openTime,
        closeTime: hours[d].closeTime,
        isClosed: false,
      }));
      await settingsApi.updateBusinessHours(payload);
    } finally {
      setSavingHours(false);
    }
  };

  if (loading)
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-8 bg-gray-200 rounded w-48" />
        <div className="h-64 bg-gray-200 rounded" />
      </div>
    );
  if (!profile) return null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('settings.title')}</h1>

      {/* Store profile */}
      <form onSubmit={handleSaveProfile} className="bg-white rounded-xl p-4 shadow-sm space-y-4">
        <h2 className="font-semibold text-gray-900">{t('settings.profile')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm text-gray-600 mb-1">{t('settings.name')}</label>
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">{t('settings.nameAr')}</label>
            <input
              value={form.nameAr}
              onChange={(e) => setForm((f) => ({ ...f, nameAr: e.target.value }))}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">{t('settings.phone')}</label>
            <input
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">{t('settings.email')}</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm text-gray-600 mb-1">{t('settings.description')}</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              rows={2}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
        </div>
        <button type="submit" disabled={savingProfile} className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50">
          {savingProfile ? t('common.saving') : t('common.save')}
        </button>
      </form>

      {/* Business hours */}
      <div className="bg-white rounded-xl p-4 shadow-sm space-y-3">
        <h2 className="font-semibold text-gray-900">{t('settings.businessHours')}</h2>
        <div className="space-y-2">
          {DAYS.map((day) => {
            const d = hours[day] ?? { openTime: '09:00', closeTime: '23:00', isClosed: true };
            return (
              <div key={day} className="flex items-center gap-3 text-sm">
                <span className="w-24 text-gray-700">{t(`settings.days.${day}`)}</span>
                <label className="flex items-center gap-1 text-gray-500">
                  <input
                    type="checkbox"
                    checked={!d.isClosed}
                    onChange={(e) => setDay(day, { isClosed: !e.target.checked })}
                  />
                  {d.isClosed ? t('settings.closed') : t('settings.open')}
                </label>
                {!d.isClosed && (
                  <>
                    <input
                      type="time"
                      value={d.openTime}
                      onChange={(e) => setDay(day, { openTime: e.target.value })}
                      className="border rounded-lg px-2 py-1"
                    />
                    <span className="text-gray-400">—</span>
                    <input
                      type="time"
                      value={d.closeTime}
                      onChange={(e) => setDay(day, { closeTime: e.target.value })}
                      className="border rounded-lg px-2 py-1"
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>
        <button onClick={handleSaveHours} disabled={savingHours} className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50">
          {savingHours ? t('common.saving') : t('common.save')}
        </button>
      </div>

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

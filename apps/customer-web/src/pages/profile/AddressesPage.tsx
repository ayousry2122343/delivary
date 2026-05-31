import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeftIcon,
  PlusIcon,
  MapPinIcon,
  TrashIcon,
  PencilIcon,
} from '@heroicons/react/24/outline';
import { customersApi, type Address, type CreateAddressPayload } from '@/api/customers.api';

export default function AddressesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CreateAddressPayload>({
    label: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    instructions: '',
    isDefault: false,
  });

  useEffect(() => {
    fetchAddresses();
  }, []);

  async function fetchAddresses() {
    try {
      const { data } = await customersApi.getAddresses();
      setAddresses(data.data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  function resetForm() {
    setForm({ label: '', addressLine1: '', addressLine2: '', city: '', instructions: '', isDefault: false });
    setEditingId(null);
    setShowForm(false);
  }

  function startEdit(addr: Address) {
    setForm({
      label: addr.label,
      addressLine1: addr.addressLine1,
      addressLine2: addr.addressLine2 ?? '',
      city: addr.city,
      instructions: addr.instructions ?? '',
      isDefault: addr.isDefault,
    });
    setEditingId(addr.id);
    setShowForm(true);
  }

  async function handleSave() {
    if (!form.label || !form.addressLine1 || !form.city) return;
    try {
      if (editingId) {
        await customersApi.updateAddress(editingId, form);
      } else {
        await customersApi.createAddress(form);
      }
      resetForm();
      await fetchAddresses();
    } catch {
      // ignore
    }
  }

  async function handleDelete(id: string) {
    try {
      await customersApi.deleteAddress(id);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    } catch {
      // ignore
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/profile')}
            className="w-9 h-9 rounded-full bg-surface-sunken flex items-center justify-center hover:bg-surface-sunken/70 transition-colors"
          >
            <ArrowLeftIcon className="w-4 h-4 text-ink-soft rtl:rotate-180" />
          </button>
          <h1 className="text-lg font-display font-bold text-ink">{t('profile.addresses')}</h1>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
          className="flex items-center gap-1 text-sm text-brand-500 font-medium hover:text-brand-600 transition-colors"
        >
          <PlusIcon className="w-4 h-4" />
          {t('profile.addAddress')}
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <div className="bg-surface rounded-2xl border border-line p-4 mb-6 space-y-3">
          <h2 className="font-display font-semibold text-ink">
            {editingId ? t('profile.editAddress') : t('profile.addAddress')}
          </h2>
          <input
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
            placeholder={t('profile.label')}
            className="w-full px-3 py-2.5 bg-surface-sunken border border-line rounded-xl text-sm text-ink placeholder:text-ink-soft focus:ring-2 focus:ring-brand-500 outline-none"
          />
          <input
            value={form.addressLine1}
            onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
            placeholder={t('profile.addressLine1')}
            className="w-full px-3 py-2.5 bg-surface-sunken border border-line rounded-xl text-sm text-ink placeholder:text-ink-soft focus:ring-2 focus:ring-brand-500 outline-none"
          />
          <input
            value={form.addressLine2 ?? ''}
            onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
            placeholder={t('profile.addressLine2')}
            className="w-full px-3 py-2.5 bg-surface-sunken border border-line rounded-xl text-sm text-ink placeholder:text-ink-soft focus:ring-2 focus:ring-brand-500 outline-none"
          />
          <input
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            placeholder={t('profile.city')}
            className="w-full px-3 py-2.5 bg-surface-sunken border border-line rounded-xl text-sm text-ink placeholder:text-ink-soft focus:ring-2 focus:ring-brand-500 outline-none"
          />
          <input
            value={form.instructions ?? ''}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
            placeholder={t('profile.instructions')}
            className="w-full px-3 py-2.5 bg-surface-sunken border border-line rounded-xl text-sm text-ink placeholder:text-ink-soft focus:ring-2 focus:ring-brand-500 outline-none"
          />
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="rounded border-line text-brand-500 focus:ring-brand-500"
            />
            {t('profile.setDefault')}
          </label>
          <div className="flex gap-2">
            <button
              onClick={handleSave}
              className="flex-1 bg-brand-500 text-white py-2.5 rounded-xl font-semibold hover:bg-brand-600 transition-colors text-sm shadow-lg shadow-brand-500/25"
            >
              {t('profile.save')}
            </button>
            <button
              onClick={resetForm}
              className="flex-1 bg-surface-sunken text-ink py-2.5 rounded-xl font-medium hover:bg-surface-sunken/70 transition-colors text-sm"
            >
              {t('profile.cancel')}
            </button>
          </div>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-surface rounded-2xl border border-line p-4 animate-pulse">
              <div className="h-4 bg-surface-sunken rounded w-1/3 mb-2" />
              <div className="h-3 bg-surface-sunken rounded w-2/3" />
            </div>
          ))}
        </div>
      ) : addresses.length > 0 ? (
        <div className="space-y-3">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="bg-surface rounded-2xl border border-line p-4 flex items-start gap-3"
            >
              <MapPinIcon className="w-5 h-5 text-brand-500 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-display font-medium text-ink">{addr.label}</h3>
                  {addr.isDefault && (
                    <span className="text-xs bg-brand-500/10 text-brand-500 px-2 py-0.5 rounded-full">
                      {t('profile.default')}
                    </span>
                  )}
                </div>
                <p className="text-sm text-ink-soft truncate font-num tabular-nums">{addr.addressLine1}</p>
                <p className="text-sm text-ink-soft">{addr.city}</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => startEdit(addr)}
                  className="w-8 h-8 rounded-lg hover:bg-surface-sunken flex items-center justify-center transition-colors"
                >
                  <PencilIcon className="w-4 h-4 text-ink-soft" />
                </button>
                <button
                  onClick={() => handleDelete(addr.id)}
                  className="w-8 h-8 rounded-lg hover:bg-danger/10 flex items-center justify-center transition-colors"
                >
                  <TrashIcon className="w-4 h-4 text-ink-soft hover:text-danger" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <div className="w-20 h-20 bg-brand-500/10 rounded-full grid place-items-center mx-auto mb-4">
            <MapPinIcon className="w-10 h-10 text-brand-500" />
          </div>
          <p className="text-ink-soft">{t('profile.noAddresses')}</p>
        </div>
      )}
    </div>
  );
}

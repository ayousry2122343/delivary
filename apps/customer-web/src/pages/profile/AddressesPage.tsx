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
            className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200"
          >
            <ArrowLeftIcon className="w-4 h-4 text-gray-600 rtl:rotate-180" />
          </button>
          <h1 className="text-lg font-bold text-gray-900">{t('profile.addresses')}</h1>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
          className="flex items-center gap-1 text-sm text-primary-500 font-medium hover:text-primary-600"
        >
          <PlusIcon className="w-4 h-4" />
          {t('profile.addAddress')}
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <div className="bg-white rounded-xl border border-gray-100 p-4 mb-6 space-y-3">
          <h2 className="font-semibold text-gray-900">
            {editingId ? t('profile.editAddress') : t('profile.addAddress')}
          </h2>
          <input
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
            placeholder={t('profile.label')}
            className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 outline-none"
          />
          <input
            value={form.addressLine1}
            onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
            placeholder={t('profile.addressLine1')}
            className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 outline-none"
          />
          <input
            value={form.addressLine2 ?? ''}
            onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
            placeholder={t('profile.addressLine2')}
            className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 outline-none"
          />
          <input
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            placeholder={t('profile.city')}
            className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 outline-none"
          />
          <input
            value={form.instructions ?? ''}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
            placeholder={t('profile.instructions')}
            className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 outline-none"
          />
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="rounded border-gray-300 text-primary-500 focus:ring-primary-500"
            />
            {t('profile.setDefault')}
          </label>
          <div className="flex gap-2">
            <button
              onClick={handleSave}
              className="flex-1 bg-primary-500 text-white py-2.5 rounded-xl font-medium hover:bg-primary-600 transition-colors text-sm"
            >
              {t('profile.save')}
            </button>
            <button
              onClick={resetForm}
              className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-xl font-medium hover:bg-gray-200 transition-colors text-sm"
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
            <div key={i} className="bg-white rounded-xl p-4 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-1/3 mb-2" />
              <div className="h-3 bg-gray-200 rounded w-2/3" />
            </div>
          ))}
        </div>
      ) : addresses.length > 0 ? (
        <div className="space-y-3">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="bg-white rounded-xl border border-gray-100 p-4 flex items-start gap-3"
            >
              <MapPinIcon className="w-5 h-5 text-gray-400 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium text-gray-900">{addr.label}</h3>
                  {addr.isDefault && (
                    <span className="text-xs bg-primary-100 text-primary-600 px-2 py-0.5 rounded-full">
                      {t('profile.default')}
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-500 truncate">{addr.addressLine1}</p>
                <p className="text-sm text-gray-400">{addr.city}</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => startEdit(addr)}
                  className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center transition-colors"
                >
                  <PencilIcon className="w-4 h-4 text-gray-400" />
                </button>
                <button
                  onClick={() => handleDelete(addr.id)}
                  className="w-8 h-8 rounded-lg hover:bg-red-50 flex items-center justify-center transition-colors"
                >
                  <TrashIcon className="w-4 h-4 text-red-400" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <MapPinIcon className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">{t('profile.noAddresses')}</p>
        </div>
      )}
    </div>
  );
}

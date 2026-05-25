import api from '@/lib/api-client';

export interface Address {
  id: string;
  label: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  lat: number | null;
  lng: number | null;
  isDefault: boolean;
  instructions: string | null;
}

export interface CreateAddressPayload {
  label: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  lat?: number;
  lng?: number;
  isDefault?: boolean;
  instructions?: string;
}

export interface FavoriteVendor {
  id: string;
  vendorId: string;
  vendorName: string;
  vendorSlug: string;
  vendorLogoUrl: string | null;
  vendorType: string;
}

export const customersApi = {
  getAddresses: () =>
    api.get<{ data: Address[] }>('/api/v1/customers/me/addresses'),

  createAddress: (payload: CreateAddressPayload) =>
    api.post<{ data: Address }>('/api/v1/customers/me/addresses', payload),

  updateAddress: (id: string, payload: Partial<CreateAddressPayload>) =>
    api.patch<{ data: Address }>(`/api/v1/customers/me/addresses/${id}`, payload),

  deleteAddress: (id: string) =>
    api.delete(`/api/v1/customers/me/addresses/${id}`),

  getFavorites: () =>
    api.get<{ data: FavoriteVendor[] }>('/api/v1/customers/me/favorites'),

  addFavorite: (vendorId: string) =>
    api.post('/api/v1/customers/me/favorites', { vendorId }),

  removeFavorite: (vendorId: string) =>
    api.delete(`/api/v1/customers/me/favorites/${vendorId}`),
};

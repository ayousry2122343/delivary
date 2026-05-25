import apiClient from '../lib/api-client';

export interface VendorProfile {
  id: string;
  name: string;
  nameAr?: string;
  slug: string;
  type: string;
  description?: string;
  coverImageUrl?: string;
  logoUrl?: string;
  phone: string;
  email?: string;
  isActive: boolean;
  isOpen: boolean;
  avgDeliveryTime: number;
  minOrderAmount: number;
  deliveryFee: number;
}

export interface BusinessHours {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export const settingsApi = {
  getProfile: () =>
    apiClient.get<{ data: VendorProfile }>('/vendors/me'),

  updateProfile: (data: Partial<VendorProfile>) =>
    apiClient.patch<{ data: VendorProfile }>('/vendors/me', data),

  toggleOpen: (isOpen: boolean) =>
    apiClient.patch('/vendors/me', { isOpen }),

  getBusinessHours: () =>
    apiClient.get<{ data: BusinessHours[] }>('/vendors/me/hours'),

  updateBusinessHours: (hours: BusinessHours[]) =>
    apiClient.put('/vendors/me/hours', { hours }),
};

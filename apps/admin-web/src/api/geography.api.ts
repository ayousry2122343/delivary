import api from './client';

export interface Country {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  currency: string;
  vatPercent: number;
  phonePrefix: string;
  isActive: boolean;
}

export interface City {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  countryCode: string;
  centerLat: number;
  centerLng: number;
  isActive: boolean;
}

export interface DeliveryZone {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  cityId: string;
  status: 'ACTIVE' | 'INACTIVE';
  baseDeliveryFee: number;
  minOrderValue: number;
  surgeMultiplier: number;
}

/** Summary shape returned by GET /geography/zones/check (no cityId/status/polygon). */
export interface ZoneSummary {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  cityCode: string;
  countryCode: string;
  baseDeliveryFee: number;
  minOrderValue: number;
  surgeMultiplier: number;
}

export interface CreateZonePayload {
  cityId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  baseDeliveryFee: number;
  polygon: unknown;
  status?: 'ACTIVE' | 'INACTIVE';
  minOrderValue?: number;
  surgeMultiplier?: number;
}

export interface UpdateZonePayload {
  nameEn?: string;
  nameAr?: string;
  status?: 'ACTIVE' | 'INACTIVE';
  baseDeliveryFee?: number;
  minOrderValue?: number;
  surgeMultiplier?: number;
  polygon?: unknown;
}

export const geographyApi = {
  getCountries: () =>
    api.get<{ data: Country[] }>('/api/v1/geography/countries'),

  getCities: (countryCode: string) =>
    api.get<{ data: City[] }>(`/api/v1/geography/countries/${countryCode}/cities`),

  getZones: () =>
    api.get<{ data: DeliveryZone[] }>('/api/v1/admin/zones'),

  createZone: (data: CreateZonePayload) =>
    api.post<{ data: DeliveryZone }>('/api/v1/admin/zones', data),

  updateZone: (id: string, data: UpdateZonePayload) =>
    api.put<{ data: DeliveryZone }>(`/api/v1/admin/zones/${id}`, data),

  deleteZone: (id: string) =>
    api.delete(`/api/v1/admin/zones/${id}`),

  checkZone: (lat: number, lng: number) =>
    api.get<{ data: { inZone: boolean; zone: ZoneSummary | null } }>('/api/v1/geography/zones/check', {
      params: { lat, lng },
    }),
};

import api from './client';

export type BannerStatus = 'ACTIVE' | 'INACTIVE';

export interface Banner {
  id: string;
  titleEn: string;
  titleAr: string;
  imageUrl: string;
  linkUrl: string | null;
  status: BannerStatus;
  position: number;
  startsAt: string;
  endsAt: string | null;
  createdAt: string;
}

export interface CreateBannerPayload {
  titleEn: string;
  titleAr: string;
  imageUrl: string;
  linkUrl?: string;
  startsAt?: string;
  endsAt?: string;
}

export interface UpdateBannerPayload extends Partial<CreateBannerPayload> {
  status?: BannerStatus;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const bannersApi = {
  list: (params?: { page?: number; limit?: number }) =>
    api.get<PaginatedResponse<Banner>>('/api/v1/marketing/banners', { params }),

  create: (data: CreateBannerPayload) =>
    api.post<{ data: Banner }>('/api/v1/marketing/banners', data),

  update: (id: string, data: UpdateBannerPayload) =>
    api.patch<{ data: Banner }>(`/api/v1/marketing/banners/${id}`, data),

  delete: (id: string) =>
    api.delete(`/api/v1/marketing/banners/${id}`),

  reorder: (items: { id: string; position: number }[]) =>
    api.patch<{ data: { success: boolean } }>('/api/v1/marketing/banners/reorder', { items }),
};

import api from './client';

export type PromotionType = 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_DELIVERY' | 'BOGO';
export type PromotionStatus = 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'DISABLED';

export interface Promotion {
  id: string;
  code: string;
  type: PromotionType;
  status: PromotionStatus;
  descriptionEn: string | null;
  descriptionAr: string | null;
  discountValue: number;
  minOrderValue: number;
  maxDiscount: number | null;
  maxUsageTotal: number | null;
  maxUsagePerUser: number;
  usageCount: number;
  vendorId: string | null;
  startsAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface CreatePromotionPayload {
  code: string;
  type: PromotionType;
  discountValue: number;
  minOrderValue?: number;
  maxDiscount?: number;
  maxUsageTotal?: number;
  maxUsagePerUser?: number;
  vendorId?: string;
  startsAt: string;
  expiresAt: string;
  descriptionEn?: string;
  descriptionAr?: string;
}

export type UpdatePromotionPayload = Partial<Omit<CreatePromotionPayload, 'code'>> & {
  status?: PromotionStatus;
};

export interface PromotionListQuery {
  page?: number;
  limit?: number;
  status?: PromotionStatus;
  vendorId?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const promotionsApi = {
  list: (params?: PromotionListQuery) =>
    api.get<PaginatedResponse<Promotion>>('/api/v1/promotions', { params }),

  getById: (id: string) =>
    api.get<{ data: Promotion }>(`/api/v1/promotions/${id}`),

  create: (data: CreatePromotionPayload) =>
    api.post<{ data: Promotion }>('/api/v1/promotions', data),

  update: (id: string, data: UpdatePromotionPayload) =>
    api.patch<{ data: Promotion }>(`/api/v1/promotions/${id}`, data),
};

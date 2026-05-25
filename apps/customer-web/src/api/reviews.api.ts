import api from '@/lib/api-client';

export interface Review {
  id: string;
  rating: number;
  comment: string | null;
  orderId: string;
  vendorId: string | null;
  productId: string | null;
  driverId: string | null;
  createdAt: string;
}

export interface CreateReviewPayload {
  orderId: string;
  vendorId?: string;
  productId?: string;
  driverId?: string;
  rating: number;
  comment?: string;
}

export const reviewsApi = {
  create: (payload: CreateReviewPayload) =>
    api.post<{ data: Review }>('/api/v1/reviews', payload),
};

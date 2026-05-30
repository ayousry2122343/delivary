import api from '@/lib/api-client';

// Mirrors the backend OrderResponseDto (apps/api orders.service.ts `toDto`).
// `status` is the real OrderStatus enum (UPPERCASE); item names are nameEn/nameAr;
// vendor is included only when the endpoint selects it (list + detail do).
export interface Order {
  id: string;
  orderNumber: string;
  status: string;
  paymentMethod: string;
  subtotal: number;
  deliveryFee: number;
  discount: number;
  tax: number;
  total: number;
  currency: string;
  vendorId: string;
  vendor?: { nameEn: string; nameAr: string } | null;
  createdAt: string;
  items: OrderItem[];
}

export interface OrderItem {
  id: string;
  productId: string;
  variantId: string | null;
  nameEn: string;
  nameAr: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  specialNotes: string | null;
}

export interface CreateOrderPayload {
  addressId: string;
  paymentMethod: string;
  promoCode?: string;
  notes?: string;
}

export const ordersApi = {
  list: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get<{ data: Order[]; meta: { total: number } }>('/api/v1/orders', { params }),

  getById: (id: string) =>
    api.get<{ data: Order }>(`/api/v1/orders/${id}`),

  create: (payload: CreateOrderPayload) =>
    api.post<{ data: Order }>('/api/v1/orders', payload),

  cancel: (id: string) =>
    api.post<{ data: Order }>(`/api/v1/orders/${id}/cancel`),
};

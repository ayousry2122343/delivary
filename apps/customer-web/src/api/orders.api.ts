import api from '@/lib/api-client';

export interface Order {
  id: string;
  orderNumber: string;
  status: string;
  type: string;
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  vendorId: string;
  vendorName: string;
  vendorLogoUrl: string | null;
  deliveryAddressId: string | null;
  createdAt: string;
  estimatedDelivery: string | null;
  items: OrderItem[];
}

export interface OrderItem {
  id: string;
  productName: string;
  productNameAr: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  variantName: string | null;
  modifiers: string[];
}

export interface CreateOrderPayload {
  addressId: string;
  paymentMethod: string;
  promoCode?: string;
  notes?: string;
}

export const ordersApi = {
  list: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get<{ data: Order[]; meta: { total: number } }>('/api/v1/orders/mine', { params }),

  getById: (id: string) =>
    api.get<{ data: Order }>(`/api/v1/orders/${id}`),

  create: (payload: CreateOrderPayload) =>
    api.post<{ data: Order }>('/api/v1/orders', payload),

  cancel: (id: string) =>
    api.patch<{ data: Order }>(`/api/v1/orders/${id}/cancel`),
};

import apiClient from '../lib/api-client';

export interface VendorOrder {
  id: string;
  orderNumber: string;
  status: string;
  customerName: string;
  customerPhone: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  notes?: string;
  createdAt: string;
  estimatedReadyAt?: string;
}

export interface OrderItem {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  modifiers?: string[];
}

export const ordersApi = {
  list: (params?: { status?: string; page?: number; limit?: number }) =>
    apiClient.get<{ data: VendorOrder[]; meta: { total: number } }>('/vendors/me/orders', { params }),

  getById: (id: string) =>
    apiClient.get<{ data: VendorOrder }>(`/orders/${id}`),

  accept: (id: string, estimatedMinutes?: number) =>
    apiClient.patch(`/orders/${id}/accept`, { estimatedMinutes }),

  reject: (id: string, reason: string) =>
    apiClient.patch(`/orders/${id}/reject`, { reason }),

  markReady: (id: string) =>
    apiClient.patch(`/orders/${id}/ready`),

  markPreparing: (id: string) =>
    apiClient.patch(`/orders/${id}/preparing`),
};

import api from './client';

export type OrderStatus =
  | 'PENDING'
  | 'PENDING_RX_VERIFICATION'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY'
  | 'PICKED_UP'
  | 'ON_THE_WAY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

export type PaymentMethod = 'COD' | 'CARD' | 'WALLET' | 'CORPORATE';

export interface OrderItem {
  id: string;
  productId: string;
  nameEn: string;
  nameAr: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  specialNotes: string | null;
}

export interface OrderStatusHistory {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string | null;
  createdAt: string;
}

export interface OrderCustomerSummary {
  fullName: string | null;
  phone: string | null;
}

export interface OrderVendorSummary {
  nameEn: string;
  nameAr: string;
}

export interface OrderDriverSummary {
  fullName: string | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  userId: string;
  vendorId: string;
  customer?: OrderCustomerSummary;
  vendor?: OrderVendorSummary;
  driver?: OrderDriverSummary;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  currency: string;
  paymentMethod: PaymentMethod;
  specialNotes: string | null;
  isExpress: boolean;
  scheduledAt: string | null;
  statusHistory: OrderStatusHistory[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderListQuery {
  page?: number;
  limit?: number;
  status?: OrderStatus;
  vendorId?: string;
  search?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const ordersApi = {
  listAdmin: (params?: OrderListQuery) =>
    api.get<PaginatedResponse<Order>>('/api/v1/orders/admin', { params }),

  getById: (id: string) =>
    api.get<{ data: Order }>(`/api/v1/orders/admin/${id}`),

  updateStatus: (id: string, data: { status: OrderStatus; note?: string }) =>
    api.patch<{ data: Order }>(`/api/v1/orders/${id}/status`, data),

  cancelOrder: (id: string, data: { reason?: string }) =>
    api.post<{ data: Order }>(`/api/v1/orders/${id}/cancel`, data),
};

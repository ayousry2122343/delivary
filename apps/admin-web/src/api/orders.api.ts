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
  productNameEn: string;
  productNameAr: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  notes: string | null;
}

export interface OrderStatusHistory {
  id: string;
  status: OrderStatus;
  note: string | null;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  customerId: string;
  customerName: string | null;
  customerPhone: string | null;
  vendorId: string;
  vendorNameEn: string;
  vendorNameAr: string;
  driverProfileId: string | null;
  driverName: string | null;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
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
    api.get<{ data: Order }>(`/api/v1/orders/${id}`),

  updateStatus: (id: string, data: { status: OrderStatus; note?: string }) =>
    api.patch<{ data: Order }>(`/api/v1/orders/${id}/status`, data),

  cancelOrder: (id: string, data: { reason?: string }) =>
    api.post<{ data: Order }>(`/api/v1/orders/${id}/cancel`, data),
};

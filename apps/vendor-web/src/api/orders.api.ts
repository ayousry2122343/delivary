import apiClient from '../lib/api-client';

export interface OrderItem {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  modifiers?: string[];
}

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

// Raw API shapes (GET /orders/vendor → OrderResponseDto[]).
interface ApiOrderItem {
  id: string;
  nameEn: string;
  nameAr: string;
  quantity: number;
  unitPrice: number;
}
interface ApiOrder {
  id: string;
  orderNumber: string;
  status: string;
  userId: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  specialNotes: string | null;
  createdAt: string;
  items: ApiOrderItem[];
}

function mapOrder(o: ApiOrder): VendorOrder {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    // The vendor order DTO does not expose customer identity; show a short ref.
    customerName: o.userId ? `#${o.userId.slice(-6)}` : '',
    customerPhone: '',
    items: o.items.map((i) => ({
      id: i.id,
      productName: i.nameEn,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
    subtotal: o.subtotal,
    deliveryFee: o.deliveryFee,
    total: o.total,
    notes: o.specialNotes ?? undefined,
    createdAt: o.createdAt,
  };
}

export const ordersApi = {
  list: async (
    params?: { status?: string; page?: number; limit?: number },
  ): Promise<{ orders: VendorOrder[]; total: number }> => {
    const { data } = await apiClient.get<{ data: ApiOrder[]; meta: { total: number } }>(
      '/orders/vendor',
      { params },
    );
    return { orders: data.data.map(mapOrder), total: data.meta.total };
  },

  /** No vendor-scoped detail route exists; derive detail from the vendor list. */
  getById: async (id: string): Promise<VendorOrder | null> => {
    const { data } = await apiClient.get<{ data: ApiOrder[] }>('/orders/vendor', {
      params: { limit: 100 },
    });
    const found = data.data.find((o) => o.id === id);
    return found ? mapOrder(found) : null;
  },

  // Single status endpoint with the API's state machine:
  // PENDING → ACCEPTED → PREPARING → READY (→ PICKED_UP by driver).
  setStatus: (id: string, status: string, note?: string) =>
    apiClient.patch(`/orders/${id}/status`, { status, ...(note ? { note } : {}) }),

  accept: (id: string) => ordersApi.setStatus(id, 'ACCEPTED'),
  reject: (id: string, reason: string) => ordersApi.setStatus(id, 'CANCELLED', reason),
  startPreparing: (id: string) => ordersApi.setStatus(id, 'PREPARING'),
  markReady: (id: string) => ordersApi.setStatus(id, 'READY'),
};

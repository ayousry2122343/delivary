import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  ordersApi,
  type Order,
  type OrderListQuery,
  type OrderStatus,
} from '@/api/orders.api';

export const useOrdersStore = defineStore('orders', () => {
  const orders = ref<Order[]>([]);
  const currentOrder = ref<Order | null>(null);
  const total = ref(0);
  const loading = ref(false);

  async function fetchOrders(query?: OrderListQuery) {
    loading.value = true;
    try {
      const res = await ordersApi.listAdmin(query);
      orders.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchOrder(id: string) {
    loading.value = true;
    try {
      const res = await ordersApi.getById(id);
      currentOrder.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function updateStatus(id: string, status: OrderStatus, note?: string): Promise<Order> {
    const res = await ordersApi.updateStatus(id, { status, note });
    currentOrder.value = res.data.data;
    return res.data.data;
  }

  async function cancelOrder(id: string, reason?: string): Promise<Order> {
    // Admin cancel routes through the admin-capable status endpoint
    // (PATCH /orders/:id/status), which bypasses the state machine for
    // admins and persists the reason as the cancellation note.
    const res = await ordersApi.updateStatus(id, { status: 'CANCELLED', note: reason });
    currentOrder.value = res.data.data;
    return res.data.data;
  }

  return {
    orders,
    currentOrder,
    total,
    loading,
    fetchOrders,
    fetchOrder,
    updateStatus,
    cancelOrder,
  };
});

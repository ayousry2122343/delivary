import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  customersApi,
  type Customer,
  type CustomerListQuery,
  type UserStatus,
} from '@/api/customers.api';

export const useCustomersStore = defineStore('customers', () => {
  const customers = ref<Customer[]>([]);
  const currentCustomer = ref<Customer | null>(null);
  const total = ref(0);
  const loading = ref(false);

  async function fetchCustomers(query?: CustomerListQuery) {
    loading.value = true;
    try {
      const res = await customersApi.list(query);
      customers.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchCustomer(id: string) {
    loading.value = true;
    try {
      const res = await customersApi.getById(id);
      currentCustomer.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function updateStatus(id: string, status: UserStatus): Promise<Customer> {
    const res = await customersApi.updateStatus(id, status);
    if (currentCustomer.value?.id === id) {
      Object.assign(currentCustomer.value, res.data.data);
    }
    return res.data.data;
  }

  return {
    customers,
    currentCustomer,
    total,
    loading,
    fetchCustomers,
    fetchCustomer,
    updateStatus,
  };
});

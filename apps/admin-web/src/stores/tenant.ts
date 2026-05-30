import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  tenantsApi,
  type Tenant,
  type TenantMe,
  type UpdateTenantMePayload,
} from '@/api/tenants.api';

export const useTenantStore = defineStore('tenant', () => {
  const currentTenant = ref<TenantMe | null>(null);
  const tenantsList = ref<Tenant[]>([]);
  const loading = ref(false);

  async function fetchMyTenant() {
    loading.value = true;
    try {
      const res = await tenantsApi.getMe();
      currentTenant.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function updateMyTenant(data: UpdateTenantMePayload) {
    loading.value = true;
    try {
      await tenantsApi.updateMe(data);
      await fetchMyTenant();
    } finally {
      loading.value = false;
    }
  }

  async function fetchAllTenants() {
    loading.value = true;
    try {
      const res = await tenantsApi.list();
      tenantsList.value = res.data.data.items;
    } finally {
      loading.value = false;
    }
  }

  async function updateTenant(id: string, data: Partial<Tenant>) {
    loading.value = true;
    try {
      await tenantsApi.update(id, data);
      await fetchAllTenants();
    } finally {
      loading.value = false;
    }
  }

  return {
    currentTenant,
    tenantsList,
    loading,
    fetchMyTenant,
    updateMyTenant,
    fetchAllTenants,
    updateTenant,
  };
});

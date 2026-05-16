import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  vendorsApi,
  type Vendor,
  type VendorListQuery,
  type CreateVendorPayload,
  type UpdateVendorPayload,
  type VendorBranch,
} from '@/api/vendors.api';

export const useVendorsStore = defineStore('vendors', () => {
  const vendors = ref<Vendor[]>([]);
  const currentVendor = ref<Vendor | null>(null);
  const branches = ref<VendorBranch[]>([]);
  const total = ref(0);
  const loading = ref(false);

  async function fetchVendors(query?: VendorListQuery) {
    loading.value = true;
    try {
      const res = await vendorsApi.list(query);
      vendors.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchVendor(id: string) {
    loading.value = true;
    try {
      const res = await vendorsApi.getById(id);
      currentVendor.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function createVendor(data: CreateVendorPayload): Promise<Vendor> {
    const res = await vendorsApi.create(data);
    return res.data.data;
  }

  async function updateVendor(id: string, data: UpdateVendorPayload): Promise<Vendor> {
    const res = await vendorsApi.update(id, data);
    if (currentVendor.value?.id === id) {
      currentVendor.value = res.data.data;
    }
    return res.data.data;
  }

  async function deleteVendor(id: string) {
    await vendorsApi.delete(id);
    vendors.value = vendors.value.filter(v => v.id !== id);
  }

  async function fetchBranches(vendorId: string) {
    const res = await vendorsApi.getBranches(vendorId);
    branches.value = res.data.data;
  }

  return {
    vendors,
    currentVendor,
    branches,
    total,
    loading,
    fetchVendors,
    fetchVendor,
    createVendor,
    updateVendor,
    deleteVendor,
    fetchBranches,
  };
});

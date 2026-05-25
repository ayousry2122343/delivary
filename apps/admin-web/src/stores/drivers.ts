import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  driversApi,
  type Driver,
  type DriverListQuery,
  type UpdateDriverPayload,
  type ReviewDocumentPayload,
  type DriverDocument,
} from '@/api/drivers.api';

export const useDriversStore = defineStore('drivers', () => {
  const drivers = ref<Driver[]>([]);
  const currentDriver = ref<Driver | null>(null);
  const total = ref(0);
  const loading = ref(false);

  async function fetchDrivers(query?: DriverListQuery) {
    loading.value = true;
    try {
      const res = await driversApi.list(query);
      drivers.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchDriver(id: string) {
    loading.value = true;
    try {
      const res = await driversApi.getById(id);
      currentDriver.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function updateDriver(id: string, data: UpdateDriverPayload): Promise<Driver> {
    const res = await driversApi.update(id, data);
    if (currentDriver.value?.id === id) {
      currentDriver.value = res.data.data;
    }
    return res.data.data;
  }

  async function reviewDocument(driverId: string, docId: string, data: ReviewDocumentPayload): Promise<DriverDocument> {
    const res = await driversApi.reviewDocument(driverId, docId, data);
    return res.data.data;
  }

  return {
    drivers,
    currentDriver,
    total,
    loading,
    fetchDrivers,
    fetchDriver,
    updateDriver,
    reviewDocument,
  };
});

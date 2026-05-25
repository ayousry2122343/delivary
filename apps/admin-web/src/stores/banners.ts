import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  bannersApi,
  type Banner,
  type CreateBannerPayload,
  type UpdateBannerPayload,
} from '@/api/banners.api';

export const useBannersStore = defineStore('banners', () => {
  const banners = ref<Banner[]>([]);
  const total = ref(0);
  const loading = ref(false);

  async function fetchBanners(params?: { page?: number; limit?: number }) {
    loading.value = true;
    try {
      const res = await bannersApi.list(params);
      banners.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function createBanner(data: CreateBannerPayload): Promise<Banner> {
    const res = await bannersApi.create(data);
    return res.data.data;
  }

  async function updateBanner(id: string, data: UpdateBannerPayload): Promise<Banner> {
    const res = await bannersApi.update(id, data);
    return res.data.data;
  }

  async function deleteBanner(id: string) {
    await bannersApi.delete(id);
    banners.value = banners.value.filter(b => b.id !== id);
  }

  async function reorderBanners(items: { id: string; position: number }[]) {
    const res = await bannersApi.reorder(items);
    banners.value = res.data.data;
  }

  return {
    banners, total, loading,
    fetchBanners, createBanner, updateBanner, deleteBanner, reorderBanners,
  };
});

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
    // Optimistically apply the new positions to the local list so the grid
    // reorders immediately, then persist and re-sync from the backend. The
    // reorder endpoint returns { success: boolean }, not the banner list.
    const positionById = new Map(items.map(i => [i.id, i.position]));
    banners.value = [...banners.value]
      .map(b => (positionById.has(b.id) ? { ...b, position: positionById.get(b.id)! } : b))
      .sort((a, b) => a.position - b.position);

    await bannersApi.reorder(items);
    await fetchBanners();
  }

  return {
    banners, total, loading,
    fetchBanners, createBanner, updateBanner, deleteBanner, reorderBanners,
  };
});

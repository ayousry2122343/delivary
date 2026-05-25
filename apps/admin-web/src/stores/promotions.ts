import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  promotionsApi,
  type Promotion,
  type PromotionListQuery,
  type CreatePromotionPayload,
  type UpdatePromotionPayload,
} from '@/api/promotions.api';

export const usePromotionsStore = defineStore('promotions', () => {
  const promotions = ref<Promotion[]>([]);
  const currentPromotion = ref<Promotion | null>(null);
  const total = ref(0);
  const loading = ref(false);

  async function fetchPromotions(query?: PromotionListQuery) {
    loading.value = true;
    try {
      const res = await promotionsApi.list(query);
      promotions.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchPromotion(id: string) {
    loading.value = true;
    try {
      const res = await promotionsApi.getById(id);
      currentPromotion.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function createPromotion(data: CreatePromotionPayload): Promise<Promotion> {
    const res = await promotionsApi.create(data);
    return res.data.data;
  }

  async function updatePromotion(id: string, data: UpdatePromotionPayload): Promise<Promotion> {
    const res = await promotionsApi.update(id, data);
    if (currentPromotion.value?.id === id) {
      currentPromotion.value = res.data.data;
    }
    return res.data.data;
  }

  return {
    promotions, currentPromotion, total, loading,
    fetchPromotions, fetchPromotion, createPromotion, updatePromotion,
  };
});

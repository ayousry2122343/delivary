import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  campaignsApi,
  type Campaign,
  type CampaignListQuery,
  type CreateCampaignPayload,
} from '@/api/campaigns.api';

export const useCampaignsStore = defineStore('campaigns', () => {
  const campaigns = ref<Campaign[]>([]);
  const currentCampaign = ref<Campaign | null>(null);
  const total = ref(0);
  const loading = ref(false);

  async function fetchCampaigns(query?: CampaignListQuery) {
    loading.value = true;
    try {
      const res = await campaignsApi.list(query);
      campaigns.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchCampaign(id: string) {
    loading.value = true;
    try {
      const res = await campaignsApi.getById(id);
      currentCampaign.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function createCampaign(data: CreateCampaignPayload): Promise<Campaign> {
    const res = await campaignsApi.create(data);
    return res.data.data;
  }

  async function updateCampaign(id: string, data: Partial<CreateCampaignPayload>): Promise<Campaign> {
    const res = await campaignsApi.update(id, data);
    if (currentCampaign.value?.id === id) {
      currentCampaign.value = res.data.data;
    }
    return res.data.data;
  }

  async function scheduleCampaign(id: string, scheduledAt: string): Promise<Campaign> {
    const res = await campaignsApi.schedule(id, scheduledAt);
    if (currentCampaign.value?.id === id) currentCampaign.value = res.data.data;
    return res.data.data;
  }

  async function sendCampaign(id: string): Promise<Campaign> {
    const res = await campaignsApi.send(id);
    if (currentCampaign.value?.id === id) currentCampaign.value = res.data.data;
    return res.data.data;
  }

  async function cancelCampaign(id: string): Promise<Campaign> {
    const res = await campaignsApi.cancel(id);
    if (currentCampaign.value?.id === id) currentCampaign.value = res.data.data;
    return res.data.data;
  }

  return {
    campaigns, currentCampaign, total, loading,
    fetchCampaigns, fetchCampaign, createCampaign, updateCampaign,
    scheduleCampaign, sendCampaign, cancelCampaign,
  };
});

<script setup lang="ts">
import { onMounted, computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import { useConfirm } from 'primevue/useconfirm';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useCampaignsStore } from '@/stores/campaigns';
import { useAppToast } from '@/composables/useToast';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const store = useCampaignsStore();
const confirm = useConfirm();
const { success, error } = useAppToast();

const campaignId = route.params.id as string;
const campaign = computed(() => store.currentCampaign);
const channelSeverity: Record<string, string> = { PUSH: 'info', EMAIL: 'warn' };

const showSchedule = ref(false);
const scheduleDate = ref('');

const canSend = computed(() => campaign.value?.status === 'DRAFT');
const canSchedule = computed(() => campaign.value?.status === 'DRAFT');
const canCancel = computed(() => campaign.value?.status === 'SCHEDULED' || campaign.value?.status === 'DRAFT');

async function sendNow() {
  confirm.require({
    header: t('campaigns.confirmSend'),
    message: t('campaigns.confirmSendMsg'),
    accept: async () => {
      try {
        await store.sendCampaign(campaignId);
        success(t('campaigns.sent'));
      } catch { error(t('common.error')); }
    },
  });
}

async function scheduleSend() {
  try {
    await store.scheduleCampaign(campaignId, new Date(scheduleDate.value).toISOString());
    success(t('campaigns.scheduled'));
    showSchedule.value = false;
  } catch { error(t('common.error')); }
}

async function cancelCampaign() {
  confirm.require({
    header: t('campaigns.confirmCancel'),
    message: t('campaigns.confirmCancelMsg'),
    accept: async () => {
      try {
        await store.cancelCampaign(campaignId);
        success(t('campaigns.cancelled'));
      } catch { error(t('common.error')); }
    },
  });
}

onMounted(() => store.fetchCampaign(campaignId));
</script>

<template>
  <div v-if="campaign">
    <PageHeader :title="campaign.name" :subtitle="t(`campaigns.audiences.${campaign.audience}`)">
      <template #actions>
        <Button v-if="canSend" :label="t('campaigns.sendNow')" icon="pi pi-send" severity="success" @click="sendNow" />
        <Button v-if="canSchedule" :label="t('campaigns.schedule')" icon="pi pi-clock" severity="info" outlined @click="showSchedule = true" />
        <Button v-if="canCancel" :label="t('campaigns.cancelCampaign')" icon="pi pi-times" severity="danger" outlined @click="cancelCampaign" />
        <Button icon="pi pi-arrow-left" text rounded severity="secondary" @click="router.push('/campaigns')" />
      </template>
    </PageHeader>

    <div class="campaign-meta">
      <StatusBadge :status="campaign.status" />
      <Tag :value="campaign.channel" :severity="channelSeverity[campaign.channel] || 'secondary'" />
      <span v-if="campaign.recipientCount" class="meta-item"><i class="pi pi-users" /> <span class="num">{{ campaign.recipientCount }}</span> {{ t('campaigns.recipients') }}</span>
      <span v-if="campaign.scheduledAt" class="meta-item"><i class="pi pi-clock" /> <span class="num">{{ new Date(campaign.scheduledAt).toLocaleString() }}</span></span>
      <span v-if="campaign.sentAt" class="meta-item"><i class="pi pi-check" /> {{ t('campaigns.sentAt') }}: <span class="num">{{ new Date(campaign.sentAt).toLocaleString() }}</span></span>
    </div>

    <div class="content-grid">
      <Card>
        <template #title>English</template>
        <template #content>
          <h3 class="content-title font-display">{{ campaign.titleEn }}</h3>
          <p class="content-body">{{ campaign.bodyEn }}</p>
        </template>
      </Card>
      <Card>
        <template #title>العربية</template>
        <template #content>
          <h3 class="content-title font-display" dir="rtl">{{ campaign.titleAr }}</h3>
          <p class="content-body" dir="rtl">{{ campaign.bodyAr }}</p>
        </template>
      </Card>
    </div>

    <Dialog v-model:visible="showSchedule" :header="t('campaigns.schedule')" :style="{ width: '400px' }" modal>
      <div class="form-field">
        <label>{{ t('campaigns.scheduledAt') }}</label>
        <InputText v-model="scheduleDate" type="datetime-local" class="w-full" />
      </div>
      <template #footer>
        <Button :label="t('common.cancel')" text @click="showSchedule = false" />
        <Button :label="t('campaigns.schedule')" icon="pi pi-clock" :disabled="!scheduleDate" @click="scheduleSend" />
      </template>
    </Dialog>
  </div>
  <div v-else class="loading-state"><i class="pi pi-spin pi-spinner" style="font-size: 2rem" /></div>
</template>

<style scoped>
.campaign-meta { display: flex; align-items: center; gap: 1rem; margin-bottom: 1.5rem; flex-wrap: wrap; }
.meta-item { display: flex; align-items: center; gap: 0.35rem; font-size: 0.85rem; color: var(--text-color-2); }
.content-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
.content-title { font-size: 1.1rem; font-weight: 700; margin-bottom: 0.5rem; color: var(--text-color); }
.content-body { font-size: 0.95rem; color: var(--text-color); line-height: 1.6; white-space: pre-line; }
.form-field { display: flex; flex-direction: column; gap: 0.35rem; }
.form-field label { font-size: 0.85rem; font-weight: 600; color: var(--text-color); }
.w-full { width: 100%; }
.loading-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
@media (max-width: 768px) { .content-grid { grid-template-columns: 1fr; } }
</style>

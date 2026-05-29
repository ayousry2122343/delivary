<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Button from 'primevue/button';
import Select from 'primevue/select';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import Tag from 'primevue/tag';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useCampaignsStore } from '@/stores/campaigns';
import { usePagination } from '@/composables/usePagination';
import { useAppToast } from '@/composables/useToast';
import type { CampaignStatus, CampaignChannel, CampaignAudience, CreateCampaignPayload } from '@/api/campaigns.api';

const { t } = useI18n();
const router = useRouter();
const store = useCampaignsStore();
const { page, limit, total, first, setFromMeta } = usePagination();
const { success, error } = useAppToast();

const statusFilter = ref<CampaignStatus | ''>('');
const showCreate = ref(false);
const creating = ref(false);

const newCampaign = ref<CreateCampaignPayload>({
  name: '', channel: 'PUSH', audience: 'ALL_CUSTOMERS',
  titleEn: '', titleAr: '', bodyEn: '', bodyAr: '',
});

const statusOptions = [
  { label: t('common.all'), value: '' },
  { label: t('campaigns.statuses.DRAFT'), value: 'DRAFT' },
  { label: t('campaigns.statuses.SCHEDULED'), value: 'SCHEDULED' },
  { label: t('campaigns.statuses.SENDING'), value: 'SENDING' },
  { label: t('campaigns.statuses.SENT'), value: 'SENT' },
  { label: t('campaigns.statuses.CANCELLED'), value: 'CANCELLED' },
];

const channelOptions: { label: string; value: CampaignChannel }[] = [
  { label: t('campaigns.channels.PUSH'), value: 'PUSH' },
  { label: t('campaigns.channels.EMAIL'), value: 'EMAIL' },
];

const audienceOptions: { label: string; value: CampaignAudience }[] = [
  { label: t('campaigns.audiences.ALL_CUSTOMERS'), value: 'ALL_CUSTOMERS' },
  { label: t('campaigns.audiences.ALL_DRIVERS'), value: 'ALL_DRIVERS' },
  { label: t('campaigns.audiences.ALL_VENDOR_OWNERS'), value: 'ALL_VENDOR_OWNERS' },
  { label: t('campaigns.audiences.ALL_USERS'), value: 'ALL_USERS' },
];

const channelSeverity: Record<string, string> = { PUSH: 'info', EMAIL: 'warn' };

async function loadCampaigns() {
  await store.fetchCampaigns({ page: page.value, limit: limit.value, status: statusFilter.value || undefined });
  setFromMeta({ total: store.total });
}

function onPage(event: { first: number; rows: number }) {
  first.value = event.first; limit.value = event.rows; loadCampaigns();
}

function viewCampaign(id: string) {
  router.push(`/campaigns/${id}`);
}

async function createCampaign() {
  creating.value = true;
  try {
    const campaign = await store.createCampaign(newCampaign.value);
    success(t('campaigns.created'));
    showCreate.value = false;
    router.push(`/campaigns/${campaign.id}`);
  } catch { error(t('common.error')); } finally { creating.value = false; }
}

watch(statusFilter, () => { page.value = 1; loadCampaigns(); });
onMounted(loadCampaigns);
</script>

<template>
  <div>
    <PageHeader :title="t('campaigns.title')" :subtitle="t('campaigns.subtitle')">
      <template #actions>
        <Button :label="t('campaigns.create')" icon="pi pi-plus" @click="showCreate = true" />
      </template>
    </PageHeader>

    <div class="filters-row">
      <Select v-model="statusFilter" :options="statusOptions" optionLabel="label" optionValue="value" :placeholder="t('campaigns.filterStatus')" class="filter-select" />
    </div>

    <DataTable :value="store.campaigns" :loading="store.loading" :lazy="true" :paginator="true" :rows="limit" :totalRecords="total" :first="first" @page="onPage" :rowsPerPageOptions="[10, 20, 50]" stripedRows>
      <Column field="name" :header="t('campaigns.name')" style="min-width: 180px">
        <template #body="{ data }"><span class="campaign-name">{{ data.name }}</span></template>
      </Column>
      <Column field="channel" :header="t('campaigns.channel')" style="min-width: 80px">
        <template #body="{ data }"><Tag :value="data.channel" :severity="channelSeverity[data.channel] || 'secondary'" /></template>
      </Column>
      <Column field="audience" :header="t('campaigns.audience')" style="min-width: 140px">
        <template #body="{ data }">{{ t(`campaigns.audiences.${data.audience}`) }}</template>
      </Column>
      <Column field="status" :header="t('campaigns.status')" style="min-width: 110px">
        <template #body="{ data }"><StatusBadge :status="data.status" /></template>
      </Column>
      <Column field="recipientCount" :header="t('campaigns.recipients')" style="min-width: 100px">
        <template #body="{ data }"><span class="num">{{ data.recipientCount }}</span></template>
      </Column>
      <Column field="createdAt" :header="t('campaigns.date')" style="min-width: 120px">
        <template #body="{ data }"><span class="num">{{ new Date(data.createdAt).toLocaleDateString() }}</span></template>
      </Column>
      <Column :header="t('common.actions')" style="min-width: 80px">
        <template #body="{ data }">
          <Button icon="pi pi-eye" text rounded severity="info" @click="viewCampaign(data.id)" />
        </template>
      </Column>
      <template #empty><div class="empty-state">{{ t('campaigns.noResults') }}</div></template>
    </DataTable>

    <Dialog v-model:visible="showCreate" :header="t('campaigns.create')" :style="{ width: '600px' }" modal>
      <div class="form-grid">
        <div class="form-field full-width"><label>{{ t('campaigns.name') }}</label><InputText v-model="newCampaign.name" class="w-full" /></div>
        <div class="form-field"><label>{{ t('campaigns.channel') }}</label><Select v-model="newCampaign.channel" :options="channelOptions" optionLabel="label" optionValue="value" class="w-full" /></div>
        <div class="form-field"><label>{{ t('campaigns.audience') }}</label><Select v-model="newCampaign.audience" :options="audienceOptions" optionLabel="label" optionValue="value" class="w-full" /></div>
        <div class="form-field"><label>{{ t('campaigns.titleEn') }}</label><InputText v-model="newCampaign.titleEn" class="w-full" /></div>
        <div class="form-field"><label>{{ t('campaigns.titleAr') }}</label><InputText v-model="newCampaign.titleAr" dir="rtl" class="w-full" /></div>
        <div class="form-field full-width"><label>{{ t('campaigns.bodyEn') }}</label><Textarea v-model="newCampaign.bodyEn" rows="3" class="w-full" /></div>
        <div class="form-field full-width"><label>{{ t('campaigns.bodyAr') }}</label><Textarea v-model="newCampaign.bodyAr" rows="3" dir="rtl" class="w-full" /></div>
      </div>
      <template #footer>
        <Button :label="t('common.cancel')" text @click="showCreate = false" />
        <Button :label="t('campaigns.create')" icon="pi pi-check" :loading="creating" :disabled="!newCampaign.name || !newCampaign.titleEn || !newCampaign.titleAr" @click="createCampaign" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.filters-row { display: flex; gap: 0.75rem; margin-bottom: 1.25rem; }
.filter-select { min-width: 180px; }
.campaign-name { font-weight: 600; color: var(--text-color); }
.empty-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.form-field { display: flex; flex-direction: column; gap: 0.35rem; }
.form-field label { font-size: 0.85rem; font-weight: 600; color: var(--text-color); }
.form-field.full-width { grid-column: 1 / -1; }
.w-full { width: 100%; }
</style>

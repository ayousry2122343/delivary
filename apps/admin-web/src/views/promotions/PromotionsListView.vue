<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Button from 'primevue/button';
import Select from 'primevue/select';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import InputNumber from 'primevue/inputnumber';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { usePromotionsStore } from '@/stores/promotions';
import { usePagination } from '@/composables/usePagination';
import { useAppToast } from '@/composables/useToast';
import type { PromotionStatus, PromotionType, CreatePromotionPayload } from '@/api/promotions.api';

const { t } = useI18n();
const store = usePromotionsStore();
const { page, limit, total, first, setFromMeta } = usePagination();
const { success, error } = useAppToast();

const statusFilter = ref<PromotionStatus | ''>('');
const showCreate = ref(false);
const creating = ref(false);
const newPromo = ref<CreatePromotionPayload>({
  code: '', type: 'PERCENTAGE', discountValue: 10,
  startsAt: new Date().toISOString().slice(0, 16),
  expiresAt: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 16),
});

const statusOptions = [
  { label: t('common.all'), value: '' },
  { label: t('promotions.statuses.DRAFT'), value: 'DRAFT' },
  { label: t('promotions.statuses.ACTIVE'), value: 'ACTIVE' },
  { label: t('promotions.statuses.EXPIRED'), value: 'EXPIRED' },
  { label: t('promotions.statuses.DISABLED'), value: 'DISABLED' },
];

const typeOptions: { label: string; value: PromotionType }[] = [
  { label: t('promotions.types.PERCENTAGE'), value: 'PERCENTAGE' },
  { label: t('promotions.types.FIXED_AMOUNT'), value: 'FIXED_AMOUNT' },
  { label: t('promotions.types.FREE_DELIVERY'), value: 'FREE_DELIVERY' },
  { label: t('promotions.types.BOGO'), value: 'BOGO' },
];

async function loadPromotions() {
  await store.fetchPromotions({ page: page.value, limit: limit.value, status: statusFilter.value || undefined });
  setFromMeta({ total: store.total });
}

function onPage(event: { first: number; rows: number }) {
  first.value = event.first; limit.value = event.rows; loadPromotions();
}

async function createPromotion() {
  creating.value = true;
  try {
    await store.createPromotion({
      ...newPromo.value,
      startsAt: new Date(newPromo.value.startsAt).toISOString(),
      expiresAt: new Date(newPromo.value.expiresAt).toISOString(),
    });
    success(t('promotions.created'));
    showCreate.value = false;
    loadPromotions();
  } catch { error(t('common.error')); } finally { creating.value = false; }
}

async function toggleStatus(id: string, current: PromotionStatus) {
  const next = current === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
  try {
    await store.updatePromotion(id, { status: next });
    success(t('promotions.statusUpdated'));
    loadPromotions();
  } catch { error(t('common.error')); }
}

watch(statusFilter, () => { page.value = 1; loadPromotions(); });
onMounted(loadPromotions);
</script>

<template>
  <div>
    <PageHeader :title="t('promotions.title')" :subtitle="t('promotions.subtitle')">
      <template #actions>
        <Button :label="t('promotions.create')" icon="pi pi-plus" @click="showCreate = true" />
      </template>
    </PageHeader>

    <div class="filters-row">
      <Select v-model="statusFilter" :options="statusOptions" optionLabel="label" optionValue="value" :placeholder="t('promotions.filterStatus')" class="filter-select" />
    </div>

    <DataTable :value="store.promotions" :loading="store.loading" :lazy="true" :paginator="true" :rows="limit" :totalRecords="total" :first="first" @page="onPage" :rowsPerPageOptions="[10, 20, 50]" stripedRows>
      <Column field="code" :header="t('promotions.code')" style="min-width: 140px">
        <template #body="{ data }"><span class="promo-code num">{{ data.code }}</span></template>
      </Column>
      <Column field="type" :header="t('promotions.type')" style="min-width: 120px">
        <template #body="{ data }">{{ t(`promotions.types.${data.type}`) }}</template>
      </Column>
      <Column field="discountValue" :header="t('promotions.discount')" style="min-width: 100px">
        <template #body="{ data }"><span class="num">{{ data.type === 'PERCENTAGE' ? `${Number(data.discountValue)}%` : Number(data.discountValue).toFixed(2) }}</span></template>
      </Column>
      <Column field="status" :header="t('promotions.status')" style="min-width: 110px">
        <template #body="{ data }"><StatusBadge :status="data.status" /></template>
      </Column>
      <Column field="usageCount" :header="t('promotions.usage')" style="min-width: 100px">
        <template #body="{ data }"><span class="num">{{ data.usageCount }}{{ data.maxUsageTotal ? ` / ${data.maxUsageTotal}` : '' }}</span></template>
      </Column>
      <Column :header="t('promotions.validity')" style="min-width: 180px">
        <template #body="{ data }"><span class="num">{{ new Date(data.startsAt).toLocaleDateString() }} — {{ new Date(data.expiresAt).toLocaleDateString() }}</span></template>
      </Column>
      <Column :header="t('common.actions')" style="min-width: 100px">
        <template #body="{ data }">
          <Button v-if="data.status === 'ACTIVE'" icon="pi pi-pause" text rounded severity="warn" v-tooltip.top="t('promotions.disable')" @click="toggleStatus(data.id, data.status)" />
          <Button v-if="data.status === 'DISABLED' || data.status === 'DRAFT'" icon="pi pi-play" text rounded severity="success" v-tooltip.top="t('promotions.activate')" @click="toggleStatus(data.id, data.status)" />
        </template>
      </Column>
      <template #empty><div class="empty-state">{{ t('promotions.noResults') }}</div></template>
    </DataTable>

    <Dialog v-model:visible="showCreate" :header="t('promotions.create')" :style="{ width: '550px' }" modal>
      <div class="form-grid">
        <div class="form-field"><label>{{ t('promotions.code') }}</label><InputText v-model="newPromo.code" class="w-full" placeholder="SUMMER25" /></div>
        <div class="form-field"><label>{{ t('promotions.type') }}</label><Select v-model="newPromo.type" :options="typeOptions" optionLabel="label" optionValue="value" class="w-full" /></div>
        <div class="form-field"><label>{{ t('promotions.discount') }}</label><InputNumber v-model="newPromo.discountValue" :min="0.01" class="w-full" /></div>
        <div class="form-field"><label>{{ t('promotions.minOrder') }}</label><InputNumber v-model="newPromo.minOrderValue" :min="0" class="w-full" /></div>
        <div class="form-field"><label>{{ t('promotions.maxDiscount') }}</label><InputNumber v-model="newPromo.maxDiscount" :min="0" class="w-full" /></div>
        <div class="form-field"><label>{{ t('promotions.maxUsage') }}</label><InputNumber v-model="newPromo.maxUsageTotal" :min="1" class="w-full" /></div>
        <div class="form-field"><label>{{ t('promotions.startsAt') }}</label><InputText v-model="newPromo.startsAt" type="datetime-local" class="w-full" /></div>
        <div class="form-field"><label>{{ t('promotions.expiresAt') }}</label><InputText v-model="newPromo.expiresAt" type="datetime-local" class="w-full" /></div>
      </div>
      <template #footer>
        <Button :label="t('common.cancel')" text @click="showCreate = false" />
        <Button :label="t('promotions.create')" icon="pi pi-check" :loading="creating" :disabled="!newPromo.code" @click="createPromotion" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.filters-row { display: flex; gap: 0.75rem; margin-bottom: 1.25rem; }
.filter-select { min-width: 180px; }
.promo-code { font-weight: 700; font-family: monospace; letter-spacing: 0.05em; background: var(--surface-ground); padding: 0.2rem 0.5rem; border-radius: 6px; }
.empty-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.form-field { display: flex; flex-direction: column; gap: 0.35rem; }
.form-field label { font-size: 0.85rem; font-weight: 600; color: var(--text-color); }
.w-full { width: 100%; }
</style>

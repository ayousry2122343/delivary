<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Button from 'primevue/button';
import Select from 'primevue/select';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useCorporateStore } from '@/stores/corporate';
import { usePagination } from '@/composables/usePagination';
import type { CorporateStatus } from '@/api/corporate.api';

const { t } = useI18n();
const router = useRouter();
const store = useCorporateStore();
const { page, limit, total, first, setFromMeta } = usePagination();

const statusFilter = ref<CorporateStatus | ''>('');

const statusOptions = [
  { label: t('common.all'), value: '' },
  { label: t('corporate.statuses.ACTIVE'), value: 'ACTIVE' },
  { label: t('corporate.statuses.SUSPENDED'), value: 'SUSPENDED' },
  { label: t('corporate.statuses.CLOSED'), value: 'CLOSED' },
];

async function loadAccounts() {
  await store.fetchAccounts({
    page: page.value,
    limit: limit.value,
    status: statusFilter.value || undefined,
  });
  setFromMeta({ total: store.total });
}

function onPage(event: { first: number; rows: number }) {
  first.value = event.first;
  limit.value = event.rows;
  loadAccounts();
}

function viewAccount(id: string) {
  router.push(`/corporate/${id}`);
}

watch(statusFilter, () => { page.value = 1; loadAccounts(); });
onMounted(loadAccounts);
</script>

<template>
  <div>
    <PageHeader :title="t('corporate.title')" :subtitle="t('corporate.subtitle')" />

    <div class="filters-row">
      <Select v-model="statusFilter" :options="statusOptions" optionLabel="label" optionValue="value" :placeholder="t('corporate.filterStatus')" class="filter-select" />
    </div>

    <DataTable :value="store.accounts" :loading="store.loading" :lazy="true" :paginator="true" :rows="limit" :totalRecords="total" :first="first" @page="onPage" :rowsPerPageOptions="[10, 20, 50]" stripedRows>
      <Column field="name" :header="t('corporate.name')" style="min-width: 200px">
        <template #body="{ data }">
          <div class="account-name">{{ data.name }}</div>
          <div class="account-contact">{{ data.contactPerson }}</div>
        </template>
      </Column>
      <Column field="status" :header="t('corporate.status')" style="min-width: 120px">
        <template #body="{ data }"><StatusBadge :status="data.status" /></template>
      </Column>
      <Column field="paymentTerms" :header="t('corporate.paymentTerms')" style="min-width: 100px" />
      <Column field="monthlyBudgetCap" :header="t('corporate.budget')" style="min-width: 120px">
        <template #body="{ data }">
          <span v-if="data.monthlyBudgetCap" class="num">{{ Number(data.monthlyBudgetCap).toLocaleString() }} {{ data.currency }}</span>
          <span v-else class="text-muted">—</span>
        </template>
      </Column>
      <Column field="_count.members" :header="t('corporate.members')" style="min-width: 80px">
        <template #body="{ data }"><span class="num">{{ data._count?.members ?? 0 }}</span></template>
      </Column>
      <Column field="_count.orderTags" :header="t('corporate.ordersCount')" style="min-width: 80px">
        <template #body="{ data }"><span class="num">{{ data._count?.orderTags ?? 0 }}</span></template>
      </Column>
      <Column :header="t('common.actions')" style="min-width: 80px">
        <template #body="{ data }">
          <Button icon="pi pi-eye" text rounded severity="info" @click="viewAccount(data.id)" />
        </template>
      </Column>
      <template #empty><div class="empty-state">{{ t('corporate.noResults') }}</div></template>
    </DataTable>
  </div>
</template>

<style scoped>
.filters-row { display: flex; gap: 0.75rem; margin-bottom: 1.25rem; }
.filter-select { min-width: 180px; }
.account-name { font-weight: 600; color: var(--text-color); }
.account-contact { font-size: 0.8rem; color: var(--text-color-2); }
.text-muted { color: var(--text-color-2); }
.empty-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

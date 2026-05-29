<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Select from 'primevue/select';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useCustomersStore } from '@/stores/customers';
import { usePagination } from '@/composables/usePagination';
import type { UserStatus } from '@/api/customers.api';

const { t } = useI18n();
const router = useRouter();
const store = useCustomersStore();
const { page, limit, total, first, setFromMeta } = usePagination();

const search = ref('');
const statusFilter = ref<UserStatus | ''>('');

const statusOptions = [
  { label: t('common.all'), value: '' },
  { label: t('customers.statuses.ACTIVE'), value: 'ACTIVE' },
  { label: t('customers.statuses.PENDING_VERIFICATION'), value: 'PENDING_VERIFICATION' },
  { label: t('customers.statuses.SUSPENDED'), value: 'SUSPENDED' },
  { label: t('customers.statuses.BANNED'), value: 'BANNED' },
];

async function loadCustomers() {
  await store.fetchCustomers({
    page: page.value,
    limit: limit.value,
    search: search.value || undefined,
    status: statusFilter.value || undefined,
  });
  setFromMeta({ total: store.total });
}

function onPage(event: { first: number; rows: number }) {
  first.value = event.first;
  limit.value = event.rows;
  loadCustomers();
}

function viewCustomer(id: string) {
  router.push(`/customers/${id}`);
}

let searchTimeout: ReturnType<typeof setTimeout>;
watch(search, () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    page.value = 1;
    loadCustomers();
  }, 400);
});

watch(statusFilter, () => {
  page.value = 1;
  loadCustomers();
});

onMounted(loadCustomers);
</script>

<template>
  <div>
    <PageHeader :title="t('customers.title')" :subtitle="t('customers.subtitle')" />

    <!-- Filters -->
    <div class="filters-row">
      <InputText
        v-model="search"
        :placeholder="t('customers.search')"
        class="filter-search"
      />
      <Select
        v-model="statusFilter"
        :options="statusOptions"
        optionLabel="label"
        optionValue="value"
        :placeholder="t('customers.filterStatus')"
        class="filter-select"
      />
    </div>

    <!-- DataTable -->
    <DataTable
      :value="store.customers"
      :loading="store.loading"
      :lazy="true"
      :paginator="true"
      :rows="limit"
      :totalRecords="total"
      :first="first"
      @page="onPage"
      :rowsPerPageOptions="[10, 20, 50]"
      stripedRows
      class="customers-table"
    >
      <Column field="fullName" :header="t('customers.name')" style="min-width: 180px">
        <template #body="{ data }">
          <div class="customer-name">{{ data.fullName || '—' }}</div>
        </template>
      </Column>

      <Column field="phone" :header="t('customers.phone')" style="min-width: 140px">
        <template #body="{ data }"><span class="num">{{ data.phone || '—' }}</span></template>
      </Column>

      <Column field="email" :header="t('customers.email')" style="min-width: 180px">
        <template #body="{ data }">{{ data.email || '—' }}</template>
      </Column>

      <Column field="status" :header="t('customers.status')" style="min-width: 130px">
        <template #body="{ data }">
          <StatusBadge :status="data.status" />
        </template>
      </Column>

      <Column field="_count.orders" :header="t('customers.orders')" style="min-width: 80px">
        <template #body="{ data }"><span class="num">{{ data._count?.orders ?? 0 }}</span></template>
      </Column>

      <Column field="lastLoginAt" :header="t('customers.lastLogin')" style="min-width: 120px">
        <template #body="{ data }">
          <span v-if="data.lastLoginAt" class="num">{{ new Date(data.lastLoginAt).toLocaleDateString() }}</span>
          <span v-else class="text-muted">—</span>
        </template>
      </Column>

      <Column :header="t('common.actions')" style="min-width: 80px">
        <template #body="{ data }">
          <Button icon="pi pi-eye" text rounded severity="info" @click="viewCustomer(data.id)" />
        </template>
      </Column>

      <template #empty>
        <div class="empty-state">{{ t('customers.noResults') }}</div>
      </template>
    </DataTable>
  </div>
</template>

<style scoped>
.filters-row { display: flex; gap: 0.75rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
.filter-search { min-width: 250px; }
.filter-select { min-width: 160px; }
.customers-table { border-radius: 12px; overflow: hidden; }
.customer-name { font-weight: 600; color: var(--text-color); }
.text-muted { color: var(--text-color-2); }
.empty-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

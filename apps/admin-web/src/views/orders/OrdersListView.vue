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
import { useOrdersStore } from '@/stores/orders';
import { usePagination } from '@/composables/usePagination';
import type { OrderStatus } from '@/api/orders.api';

const { t } = useI18n();
const router = useRouter();
const store = useOrdersStore();
const { page, limit, total, first, setFromMeta } = usePagination();

const search = ref('');
const statusFilter = ref<OrderStatus | ''>('');

const statusOptions = [
  { label: t('common.all'), value: '' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Accepted', value: 'ACCEPTED' },
  { label: 'Preparing', value: 'PREPARING' },
  { label: 'Ready', value: 'READY' },
  { label: 'Picked Up', value: 'PICKED_UP' },
  { label: 'On The Way', value: 'ON_THE_WAY' },
  { label: 'Delivered', value: 'DELIVERED' },
  { label: 'Cancelled', value: 'CANCELLED' },
  { label: 'Refunded', value: 'REFUNDED' },
];

async function loadOrders() {
  await store.fetchOrders({
    page: page.value,
    limit: limit.value,
    status: statusFilter.value || undefined,
    search: search.value || undefined,
  });
  setFromMeta({ total: store.total });
}

function onPage(event: { first: number; rows: number }) {
  first.value = event.first;
  limit.value = event.rows;
  loadOrders();
}

function viewOrder(id: string) {
  router.push(`/orders/${id}`);
}

function formatCurrency(amount: number, currency = 'EGP') {
  return `${amount.toFixed(2)} ${currency}`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

let searchTimeout: ReturnType<typeof setTimeout>;
watch(search, () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => { page.value = 1; loadOrders(); }, 400);
});

watch(statusFilter, () => { page.value = 1; loadOrders(); });

onMounted(loadOrders);
</script>

<template>
  <div>
    <PageHeader :title="t('orders.title')" :subtitle="t('orders.subtitle')" />

    <div class="filters-row">
      <InputText v-model="search" :placeholder="t('orders.search')" class="filter-search" />
      <Select v-model="statusFilter" :options="statusOptions" optionLabel="label" optionValue="value" :placeholder="t('orders.filterStatus')" class="filter-select" />
    </div>

    <DataTable
      :value="store.orders"
      :loading="store.loading"
      :lazy="true"
      :paginator="true"
      :rows="limit"
      :totalRecords="total"
      :first="first"
      @page="onPage"
      :rowsPerPageOptions="[10, 20, 50]"
      stripedRows
      class="orders-table"
    >
      <Column field="orderNumber" :header="t('orders.orderNumber')" style="min-width: 120px">
        <template #body="{ data }"><span class="order-number num">{{ data.orderNumber }}</span></template>
      </Column>
      <Column field="customer" :header="t('orders.customer')" style="min-width: 150px">
        <template #body="{ data }"><div class="cell-primary">{{ data.customer?.fullName || data.customer?.phone || '—' }}</div></template>
      </Column>
      <Column field="vendor" :header="t('orders.vendor')" style="min-width: 150px">
        <template #body="{ data }">{{ data.vendor?.nameEn || '—' }}</template>
      </Column>
      <Column field="status" :header="t('orders.status')" style="min-width: 140px">
        <template #body="{ data }"><StatusBadge :status="data.status" /></template>
      </Column>
      <Column field="total" :header="t('orders.total')" style="min-width: 110px">
        <template #body="{ data }"><span class="order-total num">{{ formatCurrency(data.total, data.currency) }}</span></template>
      </Column>
      <Column field="paymentMethod" :header="t('orders.payment')" style="min-width: 100px" />
      <Column field="createdAt" :header="t('orders.date')" style="min-width: 160px">
        <template #body="{ data }"><span class="num">{{ formatDate(data.createdAt) }}</span></template>
      </Column>
      <Column :header="t('common.actions')" style="min-width: 80px">
        <template #body="{ data }">
          <Button icon="pi pi-eye" text rounded severity="info" @click="viewOrder(data.id)" />
        </template>
      </Column>
      <template #empty><div class="empty-state">{{ t('orders.noResults') }}</div></template>
    </DataTable>
  </div>
</template>

<style scoped>
.filters-row { display: flex; gap: 0.75rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
.filter-search { min-width: 250px; }
.filter-select { min-width: 180px; }
.orders-table { border-radius: 12px; overflow: hidden; }
.order-number { font-family: 'IBM Plex Mono', monospace; font-weight: 600; color: var(--text-color); }
.cell-primary { font-weight: 500; }
.order-total { font-weight: 600; color: var(--text-color); }
.empty-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

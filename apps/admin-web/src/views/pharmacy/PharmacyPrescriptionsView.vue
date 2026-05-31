<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Tabs from 'primevue/tabs';
import TabList from 'primevue/tablist';
import Tab from 'primevue/tab';
import TabPanels from 'primevue/tabpanels';
import TabPanel from 'primevue/tabpanel';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import Tag from 'primevue/tag';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { usePharmacyStore } from '@/stores/pharmacy';
import { usePagination } from '@/composables/usePagination';
import type { PrescriptionStatus } from '@/api/pharmacy.api';

const { t } = useI18n();
const store = usePharmacyStore();
const rxPagination = usePagination();
const ctrlPagination = usePagination();

const activeTab = ref('0');
const rxStatusFilter = ref<PrescriptionStatus | ''>('');
const ctrlStartDate = ref('');
const ctrlEndDate = ref('');

const rxStatusOptions = [
  { label: t('common.all'), value: '' },
  { label: t('pharmacy.statuses.PENDING_VERIFICATION'), value: 'PENDING_VERIFICATION' },
  { label: t('pharmacy.statuses.VERIFIED'), value: 'VERIFIED' },
  { label: t('pharmacy.statuses.REJECTED'), value: 'REJECTED' },
];

const rxStatusMap: Record<string, { label: string; severity: string }> = {
  PENDING_VERIFICATION: { label: 'Pending', severity: 'warn' },
  VERIFIED: { label: 'Verified', severity: 'success' },
  REJECTED: { label: 'Rejected', severity: 'danger' },
};

async function loadPrescriptions() {
  await store.fetchPrescriptions({
    page: rxPagination.page.value, limit: rxPagination.limit.value,
    status: rxStatusFilter.value || undefined,
  });
  rxPagination.setFromMeta({ total: store.prescriptionsTotal });
}

async function loadControlled() {
  await store.fetchControlledReport({
    page: ctrlPagination.page.value, limit: ctrlPagination.limit.value,
    startDate: ctrlStartDate.value || undefined,
    endDate: ctrlEndDate.value || undefined,
  });
  ctrlPagination.setFromMeta({ total: store.controlledTotal });
}

function onRxPage(event: { first: number; rows: number }) {
  rxPagination.first.value = event.first; rxPagination.limit.value = event.rows; loadPrescriptions();
}

function onCtrlPage(event: { first: number; rows: number }) {
  ctrlPagination.first.value = event.first; ctrlPagination.limit.value = event.rows; loadControlled();
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

interface ControlledRow {
  key: string;
  orderId: string;
  orderNumber: string;
  productName: string;
  schedule: string;
  quantity: number;
  customerName: string | null;
  vendorName: string;
  createdAt: string;
}

// The controlled-report API returns one object per order, each with a
// controlledItems[] array. Flatten to one table row per controlled product.
const controlledRows = computed<ControlledRow[]>(() =>
  store.controlledItems.flatMap((order) =>
    order.controlledItems.map((item, idx) => ({
      key: `${order.orderId}:${item.productId}:${idx}`,
      orderId: order.orderId,
      orderNumber: order.orderNumber,
      productName: item.nameEn,
      schedule: item.schedule,
      quantity: item.quantity,
      customerName: order.prescriptions[0]?.patientName ?? null,
      vendorName: order.vendor?.nameEn ?? '—',
      createdAt: order.createdAt,
    })),
  ),
);

watch(rxStatusFilter, () => { rxPagination.page.value = 1; loadPrescriptions(); });
watch([ctrlStartDate, ctrlEndDate], () => { ctrlPagination.page.value = 1; loadControlled(); });

onMounted(() => {
  loadPrescriptions();
  loadControlled();
});
</script>

<template>
  <div>
    <PageHeader :title="t('pharmacy.title')" :subtitle="t('pharmacy.subtitle')" />

    <Tabs v-model:value="activeTab">
      <TabList>
        <Tab value="0">{{ t('pharmacy.prescriptions') }}</Tab>
        <Tab value="1">{{ t('pharmacy.controlledReport') }}</Tab>
      </TabList>
      <TabPanels>
        <!-- Prescriptions Tab -->
        <TabPanel value="0">
          <div class="filters-row">
            <Select v-model="rxStatusFilter" :options="rxStatusOptions" optionLabel="label" optionValue="value" :placeholder="t('pharmacy.filterStatus')" class="filter-select" />
          </div>

          <DataTable :value="store.prescriptions" :loading="store.loading" :lazy="true" :paginator="true" :rows="rxPagination.limit.value" :totalRecords="rxPagination.total.value" :first="rxPagination.first.value" @page="onRxPage" :rowsPerPageOptions="[10, 20, 50]" stripedRows>
            <Column field="id" :header="t('pharmacy.prescriptionId')" style="min-width: 100px">
              <template #body="{ data }"><span class="mono-text num">{{ data.id.slice(0, 8) }}...</span></template>
            </Column>
            <Column field="patientName" :header="t('pharmacy.patient')" style="min-width: 150px">
              <template #body="{ data }"><span class="cell-primary">{{ data.patientName }}</span></template>
            </Column>
            <Column field="customer" :header="t('pharmacy.customer')" style="min-width: 150px">
              <template #body="{ data }">{{ data.customer?.fullName || data.customer?.phone || '—' }}</template>
            </Column>
            <Column field="vendor" :header="t('pharmacy.vendor')" style="min-width: 150px">
              <template #body="{ data }">{{ data.vendor?.nameEn || '—' }}</template>
            </Column>
            <Column field="doctorName" :header="t('pharmacy.doctor')" style="min-width: 130px">
              <template #body="{ data }">{{ data.doctorName || '—' }}</template>
            </Column>
            <Column field="status" :header="t('pharmacy.status')" style="min-width: 120px">
              <template #body="{ data }"><StatusBadge :status="data.status" :map="rxStatusMap" /></template>
            </Column>
            <Column field="images" :header="t('pharmacy.images')" style="min-width: 80px">
              <template #body="{ data }"><Tag :value="`${data.images?.length || 0}`" severity="info" /></template>
            </Column>
            <Column field="createdAt" :header="t('pharmacy.date')" style="min-width: 160px">
              <template #body="{ data }"><span class="num">{{ formatDate(data.createdAt) }}</span></template>
            </Column>
            <template #empty><div class="empty-state">{{ t('pharmacy.noResults') }}</div></template>
          </DataTable>
        </TabPanel>

        <!-- Controlled Substances Tab -->
        <TabPanel value="1">
          <div class="filters-row">
            <div class="date-filter">
              <label>{{ t('pharmacy.startDate') }}</label>
              <InputText v-model="ctrlStartDate" type="date" />
            </div>
            <div class="date-filter">
              <label>{{ t('pharmacy.endDate') }}</label>
              <InputText v-model="ctrlEndDate" type="date" />
            </div>
          </div>

          <DataTable :value="controlledRows" dataKey="key" :loading="store.loading" :lazy="true" :paginator="true" :rows="ctrlPagination.limit.value" :totalRecords="ctrlPagination.total.value" :first="ctrlPagination.first.value" @page="onCtrlPage" :rowsPerPageOptions="[10, 20, 50]" stripedRows>
            <Column field="orderNumber" :header="t('pharmacy.orderNumber')" style="min-width: 110px">
              <template #body="{ data }"><span class="mono-text num">{{ data.orderNumber }}</span></template>
            </Column>
            <Column field="productName" :header="t('pharmacy.productName')" style="min-width: 180px">
              <template #body="{ data }"><span class="cell-primary">{{ data.productName }}</span></template>
            </Column>
            <Column field="schedule" :header="t('pharmacy.schedule')" style="min-width: 100px">
              <template #body="{ data }"><Tag :value="data.schedule" severity="danger" /></template>
            </Column>
            <Column field="quantity" :header="t('pharmacy.quantity')" style="min-width: 80px">
              <template #body="{ data }"><span class="num">{{ data.quantity }}</span></template>
            </Column>
            <Column field="customerName" :header="t('pharmacy.customer')" style="min-width: 140px">
              <template #body="{ data }">{{ data.customerName || '—' }}</template>
            </Column>
            <Column field="vendorName" :header="t('pharmacy.vendor')" style="min-width: 140px" />
            <Column field="createdAt" :header="t('pharmacy.date')" style="min-width: 160px">
              <template #body="{ data }"><span class="num">{{ formatDate(data.createdAt) }}</span></template>
            </Column>
            <template #empty><div class="empty-state">{{ t('pharmacy.noControlled') }}</div></template>
          </DataTable>
        </TabPanel>
      </TabPanels>
    </Tabs>
  </div>
</template>

<style scoped>
.filters-row { display: flex; gap: 0.75rem; margin-bottom: 1.25rem; margin-top: 1rem; flex-wrap: wrap; }
.filter-select { min-width: 180px; }
.date-filter { display: flex; flex-direction: column; gap: 0.25rem; }
.date-filter label { font-size: 0.8rem; font-weight: 600; color: var(--text-color-2); }
.mono-text { font-family: 'IBM Plex Mono', monospace; font-weight: 600; color: var(--text-color); font-variant-numeric: tabular-nums; }
.cell-primary { font-weight: 500; }
.empty-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

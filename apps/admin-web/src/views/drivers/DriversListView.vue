<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Button from 'primevue/button';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useDriversStore } from '@/stores/drivers';
import { usePagination } from '@/composables/usePagination';
import type { DriverStatus, DriverAvailability } from '@/api/drivers.api';

const { t } = useI18n();
const router = useRouter();
const store = useDriversStore();
const { page, limit, total, first, setFromMeta } = usePagination();

const statusFilter = ref<DriverStatus | ''>('');
const availabilityFilter = ref<DriverAvailability | ''>('');

const statusOptions = [
  { label: t('common.all'), value: '' },
  { label: t('drivers.statuses.PENDING_ONBOARDING'), value: 'PENDING_ONBOARDING' },
  { label: t('drivers.statuses.DOCUMENTS_SUBMITTED'), value: 'DOCUMENTS_SUBMITTED' },
  { label: t('drivers.statuses.APPROVED'), value: 'APPROVED' },
  { label: t('drivers.statuses.SUSPENDED'), value: 'SUSPENDED' },
  { label: t('drivers.statuses.BANNED'), value: 'BANNED' },
];

const availabilityOptions = [
  { label: t('common.all'), value: '' },
  { label: t('drivers.availability.ONLINE'), value: 'ONLINE' },
  { label: t('drivers.availability.OFFLINE'), value: 'OFFLINE' },
  { label: t('drivers.availability.BUSY'), value: 'BUSY' },
];

const availabilitySeverity: Record<string, string> = {
  ONLINE: 'success',
  OFFLINE: 'secondary',
  BUSY: 'warn',
};

async function loadDrivers() {
  await store.fetchDrivers({
    page: page.value,
    limit: limit.value,
    status: statusFilter.value || undefined,
    availability: availabilityFilter.value || undefined,
  });
  setFromMeta({ total: store.total });
}

function onPage(event: { first: number; rows: number }) {
  first.value = event.first;
  limit.value = event.rows;
  loadDrivers();
}

function viewDriver(id: string) {
  router.push(`/drivers/${id}`);
}

watch([statusFilter, availabilityFilter], () => {
  page.value = 1;
  loadDrivers();
});

onMounted(loadDrivers);
</script>

<template>
  <div>
    <PageHeader :title="t('drivers.title')" :subtitle="t('drivers.subtitle')" />

    <!-- Filters -->
    <div class="filters-row">
      <Select
        v-model="statusFilter"
        :options="statusOptions"
        optionLabel="label"
        optionValue="value"
        :placeholder="t('drivers.filterStatus')"
        class="filter-select"
      />
      <Select
        v-model="availabilityFilter"
        :options="availabilityOptions"
        optionLabel="label"
        optionValue="value"
        :placeholder="t('drivers.filterAvailability')"
        class="filter-select"
      />
    </div>

    <!-- DataTable -->
    <DataTable
      :value="store.drivers"
      :loading="store.loading"
      :lazy="true"
      :paginator="true"
      :rows="limit"
      :totalRecords="total"
      :first="first"
      @page="onPage"
      :rowsPerPageOptions="[10, 20, 50]"
      stripedRows
      class="drivers-table"
    >
      <Column field="user.fullName" :header="t('drivers.name')" style="min-width: 180px">
        <template #body="{ data }">
          <div>
            <div class="driver-name">{{ data.user?.fullName || '—' }}</div>
            <div class="driver-phone">{{ data.user?.phone || data.user?.email || '' }}</div>
          </div>
        </template>
      </Column>

      <Column field="status" :header="t('drivers.status')" style="min-width: 140px">
        <template #body="{ data }">
          <StatusBadge :status="data.status" />
        </template>
      </Column>

      <Column field="availability" :header="t('drivers.availabilityLabel')" style="min-width: 120px">
        <template #body="{ data }">
          <Tag
            :value="t(`drivers.availability.${data.availability}`)"
            :severity="availabilitySeverity[data.availability] || 'secondary'"
          />
        </template>
      </Column>

      <Column field="totalDeliveries" :header="t('drivers.deliveries')" style="min-width: 100px" />

      <Column field="averageRating" :header="t('drivers.rating')" style="min-width: 80px">
        <template #body="{ data }">
          <span v-if="data.averageRating" class="num">{{ Number(data.averageRating).toFixed(1) }} <i class="pi pi-star"></i></span>
          <span v-else class="text-muted">—</span>
        </template>
      </Column>

      <Column field="vehicles" :header="t('drivers.vehicle')" style="min-width: 120px">
        <template #body="{ data }">
          <span v-if="data.vehicles?.length"><i class="pi pi-car"></i> {{ data.vehicles[0].type }} — <span class="num">{{ data.vehicles[0].plateNumber }}</span></span>
          <span v-else class="text-muted">—</span>
        </template>
      </Column>

      <Column :header="t('common.actions')" style="min-width: 80px">
        <template #body="{ data }">
          <Button icon="pi pi-eye" text rounded severity="info" @click="viewDriver(data.id)" />
        </template>
      </Column>

      <template #empty>
        <div class="empty-state">{{ t('drivers.noResults') }}</div>
      </template>
    </DataTable>
  </div>
</template>

<style scoped>
.filters-row { display: flex; gap: 0.75rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
.filter-select { min-width: 180px; }
.drivers-table { border-radius: 12px; overflow: hidden; }
.driver-name { font-weight: 600; color: var(--text-color); }
.driver-phone { font-size: 0.8rem; color: var(--text-color-2); }
.text-muted { color: var(--text-color-2); }
.empty-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

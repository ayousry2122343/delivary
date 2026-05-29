<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Select from 'primevue/select';
import Dialog from 'primevue/dialog';
import InputNumber from 'primevue/inputnumber';
import Checkbox from 'primevue/checkbox';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useVendorsStore } from '@/stores/vendors';
import { usePagination } from '@/composables/usePagination';
import { useAppToast } from '@/composables/useToast';
import type { VendorStatus, VendorType, CreateVendorPayload } from '@/api/vendors.api';

const { t } = useI18n();
const router = useRouter();
const store = useVendorsStore();
const { page, limit, total, first, setFromMeta } = usePagination();
const { success, error } = useAppToast();

const search = ref('');
const statusFilter = ref<VendorStatus | ''>('');
const typeFilter = ref<VendorType | ''>('');
const showCreateDialog = ref(false);
const creating = ref(false);

const newVendor = ref<CreateVendorPayload>({
  nameEn: '',
  nameAr: '',
  type: 'RESTAURANT',
  commissionPct: 15,
  isHalal: false,
});

const statusOptions = [
  { label: t('common.all'), value: '' },
  { label: 'Pending KYC', value: 'PENDING_KYC' },
  { label: 'Active', value: 'ACTIVE' },
  { label: 'Suspended', value: 'SUSPENDED' },
  { label: 'Closed', value: 'CLOSED' },
];

const typeOptions = [
  { label: t('common.all'), value: '' },
  { label: 'Restaurant', value: 'RESTAURANT' },
  { label: 'Grocery', value: 'GROCERY' },
  { label: 'Pharmacy', value: 'PHARMACY' },
  { label: 'Parcels', value: 'PARCELS' },
  { label: 'Other', value: 'OTHER' },
];

async function loadVendors() {
  await store.fetchVendors({
    page: page.value,
    limit: limit.value,
    status: statusFilter.value || undefined,
    type: typeFilter.value || undefined,
    search: search.value || undefined,
  });
  setFromMeta({ total: store.total });
}

function onPage(event: { first: number; rows: number }) {
  first.value = event.first;
  limit.value = event.rows;
  loadVendors();
}

function viewVendor(id: string) {
  router.push(`/vendors/${id}`);
}

async function createVendor() {
  creating.value = true;
  try {
    const vendor = await store.createVendor(newVendor.value);
    success(t('vendors.created'));
    showCreateDialog.value = false;
    router.push(`/vendors/${vendor.id}`);
  } catch {
    error(t('common.error'));
  } finally {
    creating.value = false;
  }
}

let searchTimeout: ReturnType<typeof setTimeout>;
watch(search, () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    page.value = 1;
    loadVendors();
  }, 400);
});

watch([statusFilter, typeFilter], () => {
  page.value = 1;
  loadVendors();
});

onMounted(loadVendors);
</script>

<template>
  <div>
    <PageHeader :title="t('vendors.title')" :subtitle="t('vendors.subtitle')">
      <template #actions>
        <Button
          :label="t('vendors.create')"
          icon="pi pi-plus"
          @click="showCreateDialog = true"
        />
      </template>
    </PageHeader>

    <!-- Filters -->
    <div class="filters-row">
      <InputText
        v-model="search"
        :placeholder="t('vendors.search')"
        class="filter-search"
      />
      <Select
        v-model="statusFilter"
        :options="statusOptions"
        optionLabel="label"
        optionValue="value"
        :placeholder="t('vendors.filterStatus')"
        class="filter-select"
      />
      <Select
        v-model="typeFilter"
        :options="typeOptions"
        optionLabel="label"
        optionValue="value"
        :placeholder="t('vendors.filterType')"
        class="filter-select"
      />
    </div>

    <!-- DataTable -->
    <DataTable
      :value="store.vendors"
      :loading="store.loading"
      :lazy="true"
      :paginator="true"
      :rows="limit"
      :totalRecords="total"
      :first="first"
      @page="onPage"
      :rowsPerPageOptions="[10, 20, 50]"
      stripedRows
      class="vendors-table"
    >
      <Column field="nameEn" :header="t('vendors.name')" style="min-width: 200px">
        <template #body="{ data }">
          <div class="vendor-name-cell">
            <img v-if="data.logoUrl" :src="data.logoUrl" class="vendor-logo" :alt="data.nameEn" />
            <div v-else class="vendor-logo-placeholder">{{ data.nameEn.charAt(0) }}</div>
            <div>
              <div class="vendor-name font-display">{{ data.nameEn }}</div>
              <div class="vendor-name-ar">{{ data.nameAr }}</div>
            </div>
          </div>
        </template>
      </Column>

      <Column field="type" :header="t('vendors.type')" style="min-width: 120px" />

      <Column field="status" :header="t('vendors.status')" style="min-width: 130px">
        <template #body="{ data }">
          <StatusBadge :status="data.status" />
        </template>
      </Column>

      <Column field="commissionPct" :header="t('vendors.commission')" style="min-width: 100px">
        <template #body="{ data }"><span class="num">{{ data.commissionPct }}%</span></template>
      </Column>

      <Column field="totalOrders" :header="t('vendors.orders')" style="min-width: 100px">
        <template #body="{ data }"><span class="num">{{ data.totalOrders }}</span></template>
      </Column>

      <Column field="rating" :header="t('vendors.rating')" style="min-width: 80px">
        <template #body="{ data }">
          <span v-if="data.rating" class="num">{{ data.rating.toFixed(1) }} <i class="pi pi-star-fill rating-star"></i></span>
          <span v-else class="text-muted">—</span>
        </template>
      </Column>

      <Column :header="t('common.actions')" style="min-width: 100px">
        <template #body="{ data }">
          <Button icon="pi pi-eye" text rounded severity="info" @click="viewVendor(data.id)" />
        </template>
      </Column>

      <template #empty>
        <div class="empty-state">{{ t('vendors.noResults') }}</div>
      </template>
    </DataTable>

    <!-- Create Dialog -->
    <Dialog v-model:visible="showCreateDialog" :header="t('vendors.create')" :style="{ width: '550px' }" modal>
      <div class="form-grid">
        <div class="form-field">
          <label>{{ t('vendors.nameEn') }}</label>
          <InputText v-model="newVendor.nameEn" class="w-full" />
        </div>
        <div class="form-field">
          <label>{{ t('vendors.nameAr') }}</label>
          <InputText v-model="newVendor.nameAr" dir="rtl" class="w-full" />
        </div>
        <div class="form-field">
          <label>{{ t('vendors.type') }}</label>
          <Select v-model="newVendor.type" :options="typeOptions.slice(1)" optionLabel="label" optionValue="value" class="w-full" />
        </div>
        <div class="form-field">
          <label>{{ t('vendors.commission') }}</label>
          <InputNumber v-model="newVendor.commissionPct" suffix="%" :min="0" :max="100" class="w-full" />
        </div>
        <div class="form-field full-width">
          <label>{{ t('vendors.contactPhone') }}</label>
          <InputText v-model="newVendor.contactPhone" class="w-full" />
        </div>
        <div class="form-field full-width">
          <label>{{ t('vendors.contactEmail') }}</label>
          <InputText v-model="newVendor.contactEmail" class="w-full" />
        </div>
        <div class="form-field full-width">
          <div class="flex align-items-center gap-2">
            <Checkbox v-model="newVendor.isHalal" :binary="true" inputId="halal" />
            <label for="halal">{{ t('vendors.isHalal') }}</label>
          </div>
        </div>
      </div>
      <template #footer>
        <Button :label="t('common.cancel')" text @click="showCreateDialog = false" />
        <Button :label="t('vendors.create')" icon="pi pi-check" :loading="creating" :disabled="!newVendor.nameEn || !newVendor.nameAr" @click="createVendor" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.filters-row { display: flex; gap: 0.75rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
.filter-search { min-width: 250px; }
.filter-select { min-width: 160px; }
.vendors-table { border-radius: 12px; overflow: hidden; }
.vendor-name-cell { display: flex; align-items: center; gap: 0.75rem; }
.vendor-logo { width: 40px; height: 40px; border-radius: 10px; object-fit: cover; }
.vendor-logo-placeholder { width: 40px; height: 40px; border-radius: 10px; background: linear-gradient(135deg, #FF5E1F 0%, #F04205 100%); color: white; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 1rem; }
.vendor-name { font-weight: 600; color: var(--text-color); }
.vendor-name-ar { font-size: 0.8rem; color: var(--text-color-2); }
.text-muted { color: var(--text-color-2); }
.rating-star { color: #F59E0B; font-size: 0.8rem; }
.empty-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.form-field { display: flex; flex-direction: column; gap: 0.35rem; }
.form-field label { font-size: 0.85rem; font-weight: 600; color: var(--text-color); }
.form-field.full-width { grid-column: 1 / -1; }
.w-full { width: 100%; }
</style>

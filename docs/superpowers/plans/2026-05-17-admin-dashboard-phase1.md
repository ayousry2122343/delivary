# Admin Dashboard Phase 1: Shared Infrastructure + Vendors + Orders

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the core admin dashboard with shared DataTable patterns, vendor management with KYC approval, and order management with status transitions.

**Architecture:** Follows existing Vue 3 + PrimeVue 4 patterns. Each module gets an API file (typed Axios calls), a Pinia store (state + actions), and view components (list + detail). PrimeVue DataTable with server-side pagination. All views support EN/AR i18n and RTL.

**Tech Stack:** Vue 3.5, PrimeVue 4.3, Pinia 2, vue-router 4, vue-i18n 10, Axios, Chart.js (via PrimeVue Charts)

---

## File Structure

```
apps/admin-web/src/
├── api/
│   ├── client.ts              (existing)
│   ├── auth.api.ts            (existing)
│   ├── tenants.api.ts         (existing)
│   ├── geography.api.ts       (existing)
│   ├── vendors.api.ts         (NEW)
│   ├── orders.api.ts          (NEW)
│   └── analytics.api.ts       (NEW)
├── composables/
│   ├── useDirection.ts        (existing)
│   ├── usePagination.ts       (NEW - shared pagination logic)
│   └── useToast.ts            (NEW - toast notifications wrapper)
├── stores/
│   ├── auth.ts                (existing)
│   ├── tenant.ts              (existing)
│   ├── vendors.ts             (NEW)
│   └── orders.ts              (NEW)
├── components/
│   ├── StatusBadge.vue        (NEW - reusable status tag)
│   └── PageHeader.vue         (NEW - page title + actions)
├── views/
│   ├── vendors/
│   │   ├── VendorsListView.vue    (NEW)
│   │   └── VendorDetailView.vue   (NEW)
│   └── orders/
│       ├── OrdersListView.vue     (NEW)
│       └── OrderDetailView.vue    (NEW)
├── router/index.ts            (MODIFY - add routes)
├── layouts/AdminLayout.vue    (MODIFY - add nav items)
└── i18n/
    ├── en.json                (MODIFY - add keys)
    └── ar.json                (MODIFY - add keys)
```

---

### Task 1: Install Chart.js and Add Shared Composables

**Files:**
- Modify: `apps/admin-web/package.json`
- Create: `apps/admin-web/src/composables/usePagination.ts`
- Create: `apps/admin-web/src/composables/useToast.ts`

- [ ] **Step 1: Install chart dependencies**

```bash
cd apps/admin-web && npm install chart.js primevue-chart @primevue/themes
```

Note: PrimeVue 4 includes Chart component built-in, just need chart.js as peer dependency.

- [ ] **Step 2: Create usePagination composable**

Create `apps/admin-web/src/composables/usePagination.ts`:

```typescript
import { ref, computed } from 'vue';

export function usePagination(defaultLimit = 20) {
  const page = ref(1);
  const limit = ref(defaultLimit);
  const total = ref(0);

  const totalPages = computed(() => Math.ceil(total.value / limit.value));
  const offset = computed(() => (page.value - 1) * limit.value);
  const first = computed({
    get: () => (page.value - 1) * limit.value,
    set: (val: number) => { page.value = Math.floor(val / limit.value) + 1; },
  });

  function setFromMeta(meta: { total: number }) {
    total.value = meta.total;
  }

  function reset() {
    page.value = 1;
    total.value = 0;
  }

  return { page, limit, total, totalPages, offset, first, setFromMeta, reset };
}
```

- [ ] **Step 3: Create useToast composable**

Create `apps/admin-web/src/composables/useToast.ts`:

```typescript
import { useToast as usePrimeToast } from 'primevue/usetoast';

export function useAppToast() {
  const toast = usePrimeToast();

  function success(summary: string, detail?: string) {
    toast.add({ severity: 'success', summary, detail, life: 3000 });
  }

  function error(summary: string, detail?: string) {
    toast.add({ severity: 'error', summary, detail, life: 5000 });
  }

  function warn(summary: string, detail?: string) {
    toast.add({ severity: 'warn', summary, detail, life: 4000 });
  }

  return { success, error, warn, toast };
}
```

- [ ] **Step 4: Register Toast in App.vue**

Modify `apps/admin-web/src/App.vue` — add `<Toast />` component globally:

```vue
<script setup lang="ts">
import Toast from 'primevue/toast';
</script>

<template>
  <Toast position="top-right" />
  <router-view />
</template>
```

- [ ] **Step 5: Commit**

```bash
git add apps/admin-web/package.json apps/admin-web/src/composables/ apps/admin-web/src/App.vue
git commit -m "feat(admin-web): add shared composables (usePagination, useToast) and chart.js"
```

---

### Task 2: Create Shared UI Components

**Files:**
- Create: `apps/admin-web/src/components/StatusBadge.vue`
- Create: `apps/admin-web/src/components/PageHeader.vue`

- [ ] **Step 1: Create StatusBadge component**

Create `apps/admin-web/src/components/StatusBadge.vue`:

```vue
<script setup lang="ts">
import Tag from 'primevue/tag';

const props = defineProps<{
  status: string;
  map?: Record<string, { label: string; severity: string }>;
}>();

const defaultMap: Record<string, { label: string; severity: string }> = {
  ACTIVE: { label: 'Active', severity: 'success' },
  PENDING: { label: 'Pending', severity: 'warn' },
  PENDING_KYC: { label: 'Pending KYC', severity: 'warn' },
  PENDING_ONBOARDING: { label: 'Onboarding', severity: 'info' },
  DOCUMENTS_SUBMITTED: { label: 'Docs Submitted', severity: 'info' },
  APPROVED: { label: 'Approved', severity: 'success' },
  SUSPENDED: { label: 'Suspended', severity: 'danger' },
  CLOSED: { label: 'Closed', severity: 'secondary' },
  BANNED: { label: 'Banned', severity: 'danger' },
  CANCELLED: { label: 'Cancelled', severity: 'secondary' },
  DELIVERED: { label: 'Delivered', severity: 'success' },
  PREPARING: { label: 'Preparing', severity: 'info' },
  READY: { label: 'Ready', severity: 'info' },
  PICKED_UP: { label: 'Picked Up', severity: 'info' },
  ON_THE_WAY: { label: 'On The Way', severity: 'info' },
  ACCEPTED: { label: 'Accepted', severity: 'success' },
  REFUNDED: { label: 'Refunded', severity: 'warn' },
  PENDING_RX_VERIFICATION: { label: 'Rx Pending', severity: 'warn' },
};

const resolved = props.map?.[props.status] || defaultMap[props.status] || {
  label: props.status.replace(/_/g, ' '),
  severity: 'secondary',
};
</script>

<template>
  <Tag :value="resolved.label" :severity="resolved.severity as any" />
</template>
```

- [ ] **Step 2: Create PageHeader component**

Create `apps/admin-web/src/components/PageHeader.vue`:

```vue
<script setup lang="ts">
defineProps<{
  title: string;
  subtitle?: string;
}>();
</script>

<template>
  <div class="page-header">
    <div>
      <h1 class="page-title">{{ title }}</h1>
      <p v-if="subtitle" class="page-subtitle">{{ subtitle }}</p>
    </div>
    <div class="page-header-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 1.75rem;
  gap: 1rem;
  flex-wrap: wrap;
}

.page-title {
  font-size: 1.6rem;
  font-weight: 800;
  color: #0f172a;
  letter-spacing: -0.025em;
  margin: 0;
}

.page-subtitle {
  color: #64748b;
  font-size: 0.9rem;
  margin-top: 0.25rem;
}

.page-header-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
```

- [ ] **Step 3: Commit**

```bash
git add apps/admin-web/src/components/
git commit -m "feat(admin-web): add StatusBadge and PageHeader shared components"
```

---

### Task 3: Vendors API Module

**Files:**
- Create: `apps/admin-web/src/api/vendors.api.ts`

- [ ] **Step 1: Create vendors API module**

Create `apps/admin-web/src/api/vendors.api.ts`:

```typescript
import api from './client';

export type VendorStatus = 'PENDING_KYC' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type VendorType = 'RESTAURANT' | 'GROCERY' | 'PHARMACY' | 'PARCELS' | 'OTHER';

export interface Vendor {
  id: string;
  nameEn: string;
  nameAr: string;
  slug: string;
  type: VendorType;
  status: VendorStatus;
  descriptionEn: string | null;
  descriptionAr: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  commissionPct: number;
  isHalal: boolean;
  contactPhone: string | null;
  contactEmail: string | null;
  rating: number;
  totalOrders: number;
  createdAt: string;
  updatedAt: string;
}

export interface VendorBranch {
  id: string;
  vendorId: string;
  nameEn: string;
  nameAr: string;
  address: string;
  lat: number;
  lng: number;
  phone: string | null;
  status: string;
  isMain: boolean;
}

export interface CreateVendorPayload {
  nameEn: string;
  nameAr: string;
  type?: VendorType;
  descriptionEn?: string;
  descriptionAr?: string;
  logoUrl?: string;
  coverUrl?: string;
  commissionPct?: number;
  isHalal?: boolean;
  contactPhone?: string;
  contactEmail?: string;
}

export interface UpdateVendorPayload extends Partial<CreateVendorPayload> {
  status?: VendorStatus;
}

export interface VendorListQuery {
  page?: number;
  limit?: number;
  status?: VendorStatus;
  type?: VendorType;
  search?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const vendorsApi = {
  list: (params?: VendorListQuery) =>
    api.get<PaginatedResponse<Vendor>>('/api/v1/vendors', { params }),

  getById: (id: string) =>
    api.get<{ data: Vendor }>(`/api/v1/vendors/${id}`),

  create: (data: CreateVendorPayload) =>
    api.post<{ data: Vendor }>('/api/v1/vendors', data),

  update: (id: string, data: UpdateVendorPayload) =>
    api.patch<{ data: Vendor }>(`/api/v1/vendors/${id}`, data),

  delete: (id: string) =>
    api.delete(`/api/v1/vendors/${id}`),

  getBranches: (vendorId: string) =>
    api.get<{ data: VendorBranch[] }>(`/api/v1/vendors/${vendorId}/branches`),

  createBranch: (vendorId: string, data: Partial<VendorBranch>) =>
    api.post<{ data: VendorBranch }>(`/api/v1/vendors/${vendorId}/branches`, data),

  updateBranch: (vendorId: string, branchId: string, data: Partial<VendorBranch>) =>
    api.patch<{ data: VendorBranch }>(`/api/v1/vendors/${vendorId}/branches/${branchId}`, data),

  deleteBranch: (vendorId: string, branchId: string) =>
    api.delete(`/api/v1/vendors/${vendorId}/branches/${branchId}`),
};
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/api/vendors.api.ts
git commit -m "feat(admin-web): add vendors API module with types"
```

---

### Task 4: Vendors Pinia Store

**Files:**
- Create: `apps/admin-web/src/stores/vendors.ts`

- [ ] **Step 1: Create vendors store**

Create `apps/admin-web/src/stores/vendors.ts`:

```typescript
import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  vendorsApi,
  type Vendor,
  type VendorListQuery,
  type CreateVendorPayload,
  type UpdateVendorPayload,
  type VendorBranch,
} from '@/api/vendors.api';

export const useVendorsStore = defineStore('vendors', () => {
  const vendors = ref<Vendor[]>([]);
  const currentVendor = ref<Vendor | null>(null);
  const branches = ref<VendorBranch[]>([]);
  const total = ref(0);
  const loading = ref(false);

  async function fetchVendors(query?: VendorListQuery) {
    loading.value = true;
    try {
      const res = await vendorsApi.list(query);
      vendors.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchVendor(id: string) {
    loading.value = true;
    try {
      const res = await vendorsApi.getById(id);
      currentVendor.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function createVendor(data: CreateVendorPayload): Promise<Vendor> {
    const res = await vendorsApi.create(data);
    return res.data.data;
  }

  async function updateVendor(id: string, data: UpdateVendorPayload): Promise<Vendor> {
    const res = await vendorsApi.update(id, data);
    if (currentVendor.value?.id === id) {
      currentVendor.value = res.data.data;
    }
    return res.data.data;
  }

  async function deleteVendor(id: string) {
    await vendorsApi.delete(id);
    vendors.value = vendors.value.filter(v => v.id !== id);
  }

  async function fetchBranches(vendorId: string) {
    const res = await vendorsApi.getBranches(vendorId);
    branches.value = res.data.data;
  }

  return {
    vendors,
    currentVendor,
    branches,
    total,
    loading,
    fetchVendors,
    fetchVendor,
    createVendor,
    updateVendor,
    deleteVendor,
    fetchBranches,
  };
});
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/stores/vendors.ts
git commit -m "feat(admin-web): add vendors Pinia store"
```

---

### Task 5: Vendors List View

**Files:**
- Create: `apps/admin-web/src/views/vendors/VendorsListView.vue`

- [ ] **Step 1: Create vendors list view**

Create `apps/admin-web/src/views/vendors/VendorsListView.vue`:

```vue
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
import Textarea from 'primevue/textarea';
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
            <img
              v-if="data.logoUrl"
              :src="data.logoUrl"
              class="vendor-logo"
              :alt="data.nameEn"
            />
            <div v-else class="vendor-logo-placeholder">
              {{ data.nameEn.charAt(0) }}
            </div>
            <div>
              <div class="vendor-name">{{ data.nameEn }}</div>
              <div class="vendor-name-ar">{{ data.nameAr }}</div>
            </div>
          </div>
        </template>
      </Column>

      <Column field="type" :header="t('vendors.type')" style="min-width: 120px">
        <template #body="{ data }">
          {{ data.type }}
        </template>
      </Column>

      <Column field="status" :header="t('vendors.status')" style="min-width: 130px">
        <template #body="{ data }">
          <StatusBadge :status="data.status" />
        </template>
      </Column>

      <Column field="commissionPct" :header="t('vendors.commission')" style="min-width: 100px">
        <template #body="{ data }">
          {{ data.commissionPct }}%
        </template>
      </Column>

      <Column field="totalOrders" :header="t('vendors.orders')" style="min-width: 100px" />

      <Column field="rating" :header="t('vendors.rating')" style="min-width: 80px">
        <template #body="{ data }">
          <span v-if="data.rating">{{ data.rating.toFixed(1) }} ★</span>
          <span v-else class="text-muted">—</span>
        </template>
      </Column>

      <Column :header="t('common.actions')" style="min-width: 100px">
        <template #body="{ data }">
          <Button
            icon="pi pi-eye"
            text
            rounded
            severity="info"
            @click="viewVendor(data.id)"
          />
        </template>
      </Column>

      <template #empty>
        <div class="empty-state">{{ t('vendors.noResults') }}</div>
      </template>
    </DataTable>

    <!-- Create Dialog -->
    <Dialog
      v-model:visible="showCreateDialog"
      :header="t('vendors.create')"
      :style="{ width: '550px' }"
      modal
    >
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
          <Select
            v-model="newVendor.type"
            :options="typeOptions.slice(1)"
            optionLabel="label"
            optionValue="value"
            class="w-full"
          />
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
        <Button
          :label="t('vendors.create')"
          icon="pi pi-check"
          :loading="creating"
          :disabled="!newVendor.nameEn || !newVendor.nameAr"
          @click="createVendor"
        />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.filters-row {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
  flex-wrap: wrap;
}

.filter-search {
  min-width: 250px;
}

.filter-select {
  min-width: 160px;
}

.vendors-table {
  border-radius: 12px;
  overflow: hidden;
}

.vendor-name-cell {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.vendor-logo {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  object-fit: cover;
}

.vendor-logo-placeholder {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: linear-gradient(135deg, #FF5E1F 0%, #F04205 100%);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 1rem;
}

.vendor-name {
  font-weight: 600;
  color: #0f172a;
}

.vendor-name-ar {
  font-size: 0.8rem;
  color: #64748b;
}

.text-muted {
  color: #94a3b8;
}

.empty-state {
  text-align: center;
  padding: 3rem;
  color: #64748b;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.form-field label {
  font-size: 0.85rem;
  font-weight: 600;
  color: #334155;
}

.form-field.full-width {
  grid-column: 1 / -1;
}

.w-full {
  width: 100%;
}
</style>
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/views/vendors/VendorsListView.vue
git commit -m "feat(admin-web): add vendors list view with DataTable, filters, create dialog"
```

---

### Task 6: Vendor Detail View with KYC Approval

**Files:**
- Create: `apps/admin-web/src/views/vendors/VendorDetailView.vue`

- [ ] **Step 1: Create vendor detail view**

Create `apps/admin-web/src/views/vendors/VendorDetailView.vue`:

```vue
<script setup lang="ts">
import { onMounted, ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import InputText from 'primevue/inputtext';
import InputNumber from 'primevue/inputnumber';
import Textarea from 'primevue/textarea';
import Select from 'primevue/select';
import TabView from 'primevue/tabview';
import TabPanel from 'primevue/tabpanel';
import ConfirmDialog from 'primevue/confirmdialog';
import { useConfirm } from 'primevue/useconfirm';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useVendorsStore } from '@/stores/vendors';
import { useAppToast } from '@/composables/useToast';
import type { UpdateVendorPayload, VendorStatus } from '@/api/vendors.api';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const store = useVendorsStore();
const confirm = useConfirm();
const { success, error } = useAppToast();

const vendorId = route.params.id as string;
const editing = ref(false);
const saving = ref(false);
const editForm = ref<UpdateVendorPayload>({});

const vendor = computed(() => store.currentVendor);

const canApprove = computed(() => vendor.value?.status === 'PENDING_KYC');
const canSuspend = computed(() => vendor.value?.status === 'ACTIVE');
const canActivate = computed(() =>
  vendor.value?.status === 'SUSPENDED' || vendor.value?.status === 'PENDING_KYC'
);

function startEdit() {
  if (!vendor.value) return;
  editForm.value = {
    nameEn: vendor.value.nameEn,
    nameAr: vendor.value.nameAr,
    type: vendor.value.type,
    descriptionEn: vendor.value.descriptionEn || undefined,
    descriptionAr: vendor.value.descriptionAr || undefined,
    commissionPct: vendor.value.commissionPct,
    contactPhone: vendor.value.contactPhone || undefined,
    contactEmail: vendor.value.contactEmail || undefined,
    isHalal: vendor.value.isHalal,
  };
  editing.value = true;
}

async function saveEdit() {
  saving.value = true;
  try {
    await store.updateVendor(vendorId, editForm.value);
    success(t('common.success'));
    editing.value = false;
  } catch {
    error(t('common.error'));
  } finally {
    saving.value = false;
  }
}

async function changeStatus(status: VendorStatus) {
  confirm.require({
    header: t('vendors.confirmStatusChange'),
    message: t('vendors.confirmStatusMsg', { status }),
    accept: async () => {
      try {
        await store.updateVendor(vendorId, { status });
        success(t('vendors.statusUpdated'));
      } catch {
        error(t('common.error'));
      }
    },
  });
}

onMounted(async () => {
  await store.fetchVendor(vendorId);
  await store.fetchBranches(vendorId);
});
</script>

<template>
  <div v-if="vendor">
    <ConfirmDialog />

    <PageHeader :title="vendor.nameEn" :subtitle="vendor.nameAr">
      <template #actions>
        <Button
          v-if="canApprove"
          :label="t('vendors.approve')"
          icon="pi pi-check"
          severity="success"
          @click="changeStatus('ACTIVE')"
        />
        <Button
          v-if="canSuspend"
          :label="t('vendors.suspend')"
          icon="pi pi-ban"
          severity="danger"
          outlined
          @click="changeStatus('SUSPENDED')"
        />
        <Button
          v-if="canActivate && vendor.status === 'SUSPENDED'"
          :label="t('vendors.reactivate')"
          icon="pi pi-replay"
          severity="success"
          outlined
          @click="changeStatus('ACTIVE')"
        />
        <Button
          v-if="!editing"
          :label="t('common.edit')"
          icon="pi pi-pencil"
          severity="secondary"
          @click="startEdit"
        />
        <Button
          icon="pi pi-arrow-left"
          text
          rounded
          severity="secondary"
          @click="router.push('/vendors')"
        />
      </template>
    </PageHeader>

    <!-- Status Banner for Pending KYC -->
    <div v-if="vendor.status === 'PENDING_KYC'" class="kyc-banner">
      <i class="pi pi-exclamation-triangle" />
      <span>{{ t('vendors.kycPending') }}</span>
    </div>

    <TabView>
      <TabPanel :header="t('vendors.details')">
        <div v-if="!editing" class="detail-grid">
          <Card class="detail-card">
            <template #content>
              <div class="detail-rows">
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.status') }}</span>
                  <StatusBadge :status="vendor.status" />
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.type') }}</span>
                  <span>{{ vendor.type }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.commission') }}</span>
                  <span>{{ vendor.commissionPct }}%</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.rating') }}</span>
                  <span v-if="vendor.rating">{{ vendor.rating.toFixed(1) }} ★</span>
                  <span v-else class="text-muted">{{ t('vendors.noRating') }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.orders') }}</span>
                  <span>{{ vendor.totalOrders }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.contactPhone') }}</span>
                  <span>{{ vendor.contactPhone || '—' }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.contactEmail') }}</span>
                  <span>{{ vendor.contactEmail || '—' }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.isHalal') }}</span>
                  <Tag :value="vendor.isHalal ? t('common.yes') : t('common.no')" :severity="vendor.isHalal ? 'success' : 'secondary'" />
                </div>
                <div v-if="vendor.descriptionEn" class="detail-row">
                  <span class="detail-label">{{ t('vendors.description') }}</span>
                  <span>{{ vendor.descriptionEn }}</span>
                </div>
              </div>
            </template>
          </Card>
        </div>

        <!-- Edit Form -->
        <div v-else class="edit-form">
          <Card>
            <template #content>
              <div class="form-grid">
                <div class="form-field">
                  <label>{{ t('vendors.nameEn') }}</label>
                  <InputText v-model="editForm.nameEn" class="w-full" />
                </div>
                <div class="form-field">
                  <label>{{ t('vendors.nameAr') }}</label>
                  <InputText v-model="editForm.nameAr" dir="rtl" class="w-full" />
                </div>
                <div class="form-field">
                  <label>{{ t('vendors.commission') }}</label>
                  <InputNumber v-model="editForm.commissionPct" suffix="%" :min="0" :max="100" class="w-full" />
                </div>
                <div class="form-field">
                  <label>{{ t('vendors.contactPhone') }}</label>
                  <InputText v-model="editForm.contactPhone" class="w-full" />
                </div>
                <div class="form-field full-width">
                  <label>{{ t('vendors.contactEmail') }}</label>
                  <InputText v-model="editForm.contactEmail" class="w-full" />
                </div>
                <div class="form-field full-width">
                  <label>{{ t('vendors.descriptionEn') }}</label>
                  <Textarea v-model="editForm.descriptionEn" rows="3" class="w-full" />
                </div>
              </div>
              <div class="form-actions">
                <Button :label="t('common.cancel')" text @click="editing = false" />
                <Button :label="t('common.save')" icon="pi pi-check" :loading="saving" @click="saveEdit" />
              </div>
            </template>
          </Card>
        </div>
      </TabPanel>

      <TabPanel :header="t('vendors.branches')">
        <div v-if="store.branches.length === 0" class="empty-state">
          {{ t('vendors.noBranches') }}
        </div>
        <div v-else class="branches-grid">
          <Card v-for="branch in store.branches" :key="branch.id" class="branch-card">
            <template #content>
              <div class="branch-header">
                <span class="branch-name">{{ branch.nameEn }}</span>
                <Tag v-if="branch.isMain" value="Main" severity="info" />
              </div>
              <div class="branch-address">{{ branch.address }}</div>
              <div v-if="branch.phone" class="branch-phone">
                <i class="pi pi-phone" /> {{ branch.phone }}
              </div>
            </template>
          </Card>
        </div>
      </TabPanel>
    </TabView>
  </div>

  <div v-else class="loading-state">
    <i class="pi pi-spin pi-spinner" style="font-size: 2rem" />
  </div>
</template>

<style scoped>
.kyc-banner {
  background: #fef3c7;
  border: 1px solid #f59e0b;
  border-radius: 10px;
  padding: 0.75rem 1.25rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
  color: #92400e;
  font-weight: 500;
}

.detail-grid {
  max-width: 700px;
}

.detail-rows {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.detail-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--surface-border);
}

.detail-row:last-child {
  border-bottom: none;
}

.detail-label {
  font-size: 0.85rem;
  color: #64748b;
  font-weight: 500;
}

.text-muted {
  color: #94a3b8;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.form-field label {
  font-size: 0.85rem;
  font-weight: 600;
  color: #334155;
}

.form-field.full-width {
  grid-column: 1 / -1;
}

.w-full {
  width: 100%;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--surface-border);
}

.branches-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1rem;
}

.branch-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;
}

.branch-name {
  font-weight: 600;
}

.branch-address {
  font-size: 0.85rem;
  color: #64748b;
  margin-bottom: 0.35rem;
}

.branch-phone {
  font-size: 0.85rem;
  color: #334155;
}

.empty-state,
.loading-state {
  text-align: center;
  padding: 3rem;
  color: #64748b;
}
</style>
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/views/vendors/VendorDetailView.vue
git commit -m "feat(admin-web): add vendor detail view with KYC approval, edit form, branches"
```

---

### Task 7: Orders API Module

**Files:**
- Create: `apps/admin-web/src/api/orders.api.ts`

- [ ] **Step 1: Create orders API module**

Create `apps/admin-web/src/api/orders.api.ts`:

```typescript
import api from './client';

export type OrderStatus =
  | 'PENDING'
  | 'PENDING_RX_VERIFICATION'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY'
  | 'PICKED_UP'
  | 'ON_THE_WAY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

export type PaymentMethod = 'COD' | 'CARD' | 'WALLET' | 'CORPORATE';

export interface OrderItem {
  id: string;
  productId: string;
  productNameEn: string;
  productNameAr: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  notes: string | null;
}

export interface OrderStatusHistory {
  id: string;
  status: OrderStatus;
  note: string | null;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  customerId: string;
  customerName: string | null;
  customerPhone: string | null;
  vendorId: string;
  vendorNameEn: string;
  vendorNameAr: string;
  driverProfileId: string | null;
  driverName: string | null;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  specialNotes: string | null;
  isExpress: boolean;
  scheduledAt: string | null;
  statusHistory: OrderStatusHistory[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderListQuery {
  page?: number;
  limit?: number;
  status?: OrderStatus;
  vendorId?: string;
  search?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const ordersApi = {
  listAdmin: (params?: OrderListQuery) =>
    api.get<PaginatedResponse<Order>>('/api/v1/orders/admin', { params }),

  getById: (id: string) =>
    api.get<{ data: Order }>(`/api/v1/orders/${id}`),

  updateStatus: (id: string, data: { status: OrderStatus; note?: string }) =>
    api.patch<{ data: Order }>(`/api/v1/orders/${id}/status`, data),

  cancelOrder: (id: string, data: { reason?: string }) =>
    api.post<{ data: Order }>(`/api/v1/orders/${id}/cancel`, data),
};
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/api/orders.api.ts
git commit -m "feat(admin-web): add orders API module with types"
```

---

### Task 8: Orders Pinia Store

**Files:**
- Create: `apps/admin-web/src/stores/orders.ts`

- [ ] **Step 1: Create orders store**

Create `apps/admin-web/src/stores/orders.ts`:

```typescript
import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  ordersApi,
  type Order,
  type OrderListQuery,
  type OrderStatus,
} from '@/api/orders.api';

export const useOrdersStore = defineStore('orders', () => {
  const orders = ref<Order[]>([]);
  const currentOrder = ref<Order | null>(null);
  const total = ref(0);
  const loading = ref(false);

  async function fetchOrders(query?: OrderListQuery) {
    loading.value = true;
    try {
      const res = await ordersApi.listAdmin(query);
      orders.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchOrder(id: string) {
    loading.value = true;
    try {
      const res = await ordersApi.getById(id);
      currentOrder.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function updateStatus(id: string, status: OrderStatus, note?: string): Promise<Order> {
    const res = await ordersApi.updateStatus(id, { status, note });
    currentOrder.value = res.data.data;
    return res.data.data;
  }

  async function cancelOrder(id: string, reason?: string): Promise<Order> {
    const res = await ordersApi.cancelOrder(id, { reason });
    currentOrder.value = res.data.data;
    return res.data.data;
  }

  return {
    orders,
    currentOrder,
    total,
    loading,
    fetchOrders,
    fetchOrder,
    updateStatus,
    cancelOrder,
  };
});
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/stores/orders.ts
git commit -m "feat(admin-web): add orders Pinia store"
```

---

### Task 9: Orders List View

**Files:**
- Create: `apps/admin-web/src/views/orders/OrdersListView.vue`

- [ ] **Step 1: Create orders list view**

Create `apps/admin-web/src/views/orders/OrdersListView.vue`:

```vue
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

function formatCurrency(amount: number) {
  return `${amount.toFixed(2)} SAR`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

let searchTimeout: ReturnType<typeof setTimeout>;
watch(search, () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    page.value = 1;
    loadOrders();
  }, 400);
});

watch(statusFilter, () => {
  page.value = 1;
  loadOrders();
});

onMounted(loadOrders);
</script>

<template>
  <div>
    <PageHeader :title="t('orders.title')" :subtitle="t('orders.subtitle')" />

    <!-- Filters -->
    <div class="filters-row">
      <InputText
        v-model="search"
        :placeholder="t('orders.search')"
        class="filter-search"
      />
      <Select
        v-model="statusFilter"
        :options="statusOptions"
        optionLabel="label"
        optionValue="value"
        :placeholder="t('orders.filterStatus')"
        class="filter-select"
      />
    </div>

    <!-- DataTable -->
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
        <template #body="{ data }">
          <span class="order-number">{{ data.orderNumber }}</span>
        </template>
      </Column>

      <Column field="customerName" :header="t('orders.customer')" style="min-width: 150px">
        <template #body="{ data }">
          <div>
            <div class="cell-primary">{{ data.customerName || data.customerPhone }}</div>
          </div>
        </template>
      </Column>

      <Column field="vendorNameEn" :header="t('orders.vendor')" style="min-width: 150px">
        <template #body="{ data }">
          {{ data.vendorNameEn }}
        </template>
      </Column>

      <Column field="status" :header="t('orders.status')" style="min-width: 140px">
        <template #body="{ data }">
          <StatusBadge :status="data.status" />
        </template>
      </Column>

      <Column field="total" :header="t('orders.total')" style="min-width: 110px">
        <template #body="{ data }">
          <span class="order-total">{{ formatCurrency(data.total) }}</span>
        </template>
      </Column>

      <Column field="paymentMethod" :header="t('orders.payment')" style="min-width: 100px">
        <template #body="{ data }">
          {{ data.paymentMethod }}
        </template>
      </Column>

      <Column field="createdAt" :header="t('orders.date')" style="min-width: 160px">
        <template #body="{ data }">
          {{ formatDate(data.createdAt) }}
        </template>
      </Column>

      <Column :header="t('common.actions')" style="min-width: 80px">
        <template #body="{ data }">
          <Button
            icon="pi pi-eye"
            text
            rounded
            severity="info"
            @click="viewOrder(data.id)"
          />
        </template>
      </Column>

      <template #empty>
        <div class="empty-state">{{ t('orders.noResults') }}</div>
      </template>
    </DataTable>
  </div>
</template>

<style scoped>
.filters-row {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
  flex-wrap: wrap;
}

.filter-search {
  min-width: 250px;
}

.filter-select {
  min-width: 180px;
}

.orders-table {
  border-radius: 12px;
  overflow: hidden;
}

.order-number {
  font-family: 'IBM Plex Mono', monospace;
  font-weight: 600;
  color: #0f172a;
}

.cell-primary {
  font-weight: 500;
}

.order-total {
  font-weight: 600;
  color: #0f172a;
}

.empty-state {
  text-align: center;
  padding: 3rem;
  color: #64748b;
}
</style>
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/views/orders/OrdersListView.vue
git commit -m "feat(admin-web): add orders list view with status filters and pagination"
```

---

### Task 10: Order Detail View with Status Transitions

**Files:**
- Create: `apps/admin-web/src/views/orders/OrderDetailView.vue`

- [ ] **Step 1: Create order detail view**

Create `apps/admin-web/src/views/orders/OrderDetailView.vue`:

```vue
<script setup lang="ts">
import { onMounted, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import Timeline from 'primevue/timeline';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import ConfirmDialog from 'primevue/confirmdialog';
import { useConfirm } from 'primevue/useconfirm';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useOrdersStore } from '@/stores/orders';
import { useAppToast } from '@/composables/useToast';
import type { OrderStatus } from '@/api/orders.api';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const store = useOrdersStore();
const confirm = useConfirm();
const { success, error } = useAppToast();

const orderId = route.params.id as string;
const order = computed(() => store.currentOrder);

const nextStatusMap: Partial<Record<OrderStatus, { label: string; status: OrderStatus; icon: string }[]>> = {
  PENDING: [{ label: 'Accept', status: 'ACCEPTED', icon: 'pi pi-check' }],
  ACCEPTED: [{ label: 'Preparing', status: 'PREPARING', icon: 'pi pi-box' }],
  PREPARING: [{ label: 'Ready', status: 'READY', icon: 'pi pi-check-circle' }],
  READY: [{ label: 'Picked Up', status: 'PICKED_UP', icon: 'pi pi-car' }],
  PICKED_UP: [{ label: 'On The Way', status: 'ON_THE_WAY', icon: 'pi pi-truck' }],
  ON_THE_WAY: [{ label: 'Delivered', status: 'DELIVERED', icon: 'pi pi-flag' }],
};

const availableTransitions = computed(() => {
  if (!order.value) return [];
  return nextStatusMap[order.value.status] || [];
});

const canCancel = computed(() => {
  if (!order.value) return false;
  return ['PENDING', 'ACCEPTED', 'PREPARING'].includes(order.value.status);
});

async function advanceStatus(status: OrderStatus) {
  confirm.require({
    header: t('orders.confirmTransition'),
    message: t('orders.confirmTransitionMsg', { status: status.replace(/_/g, ' ') }),
    accept: async () => {
      try {
        await store.updateStatus(orderId, status);
        success(t('orders.statusUpdated'));
      } catch {
        error(t('common.error'));
      }
    },
  });
}

async function handleCancel() {
  confirm.require({
    header: t('orders.confirmCancel'),
    message: t('orders.confirmCancelMsg'),
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await store.cancelOrder(orderId, 'Cancelled by admin');
        success(t('orders.cancelled'));
      } catch {
        error(t('common.error'));
      }
    },
  });
}

function formatCurrency(amount: number) {
  return `${amount.toFixed(2)} SAR`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

onMounted(() => store.fetchOrder(orderId));
</script>

<template>
  <div v-if="order">
    <ConfirmDialog />

    <PageHeader
      :title="`${t('orders.order')} #${order.orderNumber}`"
      :subtitle="formatDate(order.createdAt)"
    >
      <template #actions>
        <Button
          v-for="transition in availableTransitions"
          :key="transition.status"
          :label="transition.label"
          :icon="transition.icon"
          severity="success"
          @click="advanceStatus(transition.status)"
        />
        <Button
          v-if="canCancel"
          :label="t('orders.cancel')"
          icon="pi pi-times"
          severity="danger"
          outlined
          @click="handleCancel"
        />
        <Button
          icon="pi pi-arrow-left"
          text
          rounded
          severity="secondary"
          @click="router.push('/orders')"
        />
      </template>
    </PageHeader>

    <div class="order-layout">
      <!-- Left Column: Order Info -->
      <div class="order-main">
        <!-- Summary Cards -->
        <div class="summary-row">
          <Card class="summary-card">
            <template #content>
              <div class="summary-label">{{ t('orders.status') }}</div>
              <StatusBadge :status="order.status" />
            </template>
          </Card>
          <Card class="summary-card">
            <template #content>
              <div class="summary-label">{{ t('orders.total') }}</div>
              <div class="summary-value">{{ formatCurrency(order.total) }}</div>
            </template>
          </Card>
          <Card class="summary-card">
            <template #content>
              <div class="summary-label">{{ t('orders.payment') }}</div>
              <div class="summary-value">{{ order.paymentMethod }}</div>
            </template>
          </Card>
          <Card v-if="order.isExpress" class="summary-card express">
            <template #content>
              <div class="summary-label">{{ t('orders.express') }}</div>
              <Tag value="Express" severity="warn" />
            </template>
          </Card>
        </div>

        <!-- Order Items -->
        <Card class="items-card">
          <template #title>{{ t('orders.items') }}</template>
          <template #content>
            <DataTable :value="order.items" stripedRows>
              <Column field="productNameEn" :header="t('orders.product')" />
              <Column field="quantity" :header="t('orders.qty')" style="width: 80px" />
              <Column field="unitPrice" :header="t('orders.unitPrice')">
                <template #body="{ data }">{{ formatCurrency(data.unitPrice) }}</template>
              </Column>
              <Column field="totalPrice" :header="t('orders.itemTotal')">
                <template #body="{ data }">{{ formatCurrency(data.totalPrice) }}</template>
              </Column>
            </DataTable>

            <div class="order-totals">
              <div class="total-row">
                <span>{{ t('orders.subtotal') }}</span>
                <span>{{ formatCurrency(order.subtotal) }}</span>
              </div>
              <div class="total-row">
                <span>{{ t('orders.deliveryFee') }}</span>
                <span>{{ formatCurrency(order.deliveryFee) }}</span>
              </div>
              <div v-if="order.discount > 0" class="total-row discount">
                <span>{{ t('orders.discount') }}</span>
                <span>-{{ formatCurrency(order.discount) }}</span>
              </div>
              <div class="total-row grand-total">
                <span>{{ t('orders.grandTotal') }}</span>
                <span>{{ formatCurrency(order.total) }}</span>
              </div>
            </div>
          </template>
        </Card>

        <!-- People -->
        <div class="people-row">
          <Card class="people-card">
            <template #title>{{ t('orders.customer') }}</template>
            <template #content>
              <div class="person-name">{{ order.customerName || '—' }}</div>
              <div class="person-detail">{{ order.customerPhone }}</div>
            </template>
          </Card>
          <Card class="people-card">
            <template #title>{{ t('orders.vendor') }}</template>
            <template #content>
              <div class="person-name">{{ order.vendorNameEn }}</div>
              <div class="person-detail">{{ order.vendorNameAr }}</div>
            </template>
          </Card>
          <Card class="people-card">
            <template #title>{{ t('orders.driver') }}</template>
            <template #content>
              <div v-if="order.driverName" class="person-name">{{ order.driverName }}</div>
              <div v-else class="person-detail">{{ t('orders.noDriver') }}</div>
            </template>
          </Card>
        </div>
      </div>

      <!-- Right Column: Timeline -->
      <div class="order-sidebar">
        <Card>
          <template #title>{{ t('orders.timeline') }}</template>
          <template #content>
            <Timeline :value="order.statusHistory" class="order-timeline">
              <template #content="{ item }">
                <div class="timeline-entry">
                  <StatusBadge :status="item.status" />
                  <div class="timeline-date">{{ formatDate(item.createdAt) }}</div>
                  <div v-if="item.note" class="timeline-note">{{ item.note }}</div>
                </div>
              </template>
            </Timeline>
          </template>
        </Card>

        <Card v-if="order.specialNotes">
          <template #title>{{ t('orders.notes') }}</template>
          <template #content>
            <p class="order-notes">{{ order.specialNotes }}</p>
          </template>
        </Card>
      </div>
    </div>
  </div>

  <div v-else class="loading-state">
    <i class="pi pi-spin pi-spinner" style="font-size: 2rem" />
  </div>
</template>

<style scoped>
.order-layout {
  display: grid;
  grid-template-columns: 1fr 320px;
  gap: 1.5rem;
  align-items: start;
}

@media (max-width: 991px) {
  .order-layout {
    grid-template-columns: 1fr;
  }
}

.summary-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.summary-card {
  text-align: center;
}

.summary-card.express {
  border: 1px solid #f59e0b;
}

.summary-label {
  font-size: 0.8rem;
  color: #64748b;
  margin-bottom: 0.5rem;
  font-weight: 500;
}

.summary-value {
  font-size: 1.25rem;
  font-weight: 700;
  color: #0f172a;
}

.items-card {
  margin-bottom: 1.5rem;
}

.order-totals {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--surface-border);
  max-width: 300px;
  margin-inline-start: auto;
}

.total-row {
  display: flex;
  justify-content: space-between;
  padding: 0.35rem 0;
  font-size: 0.9rem;
}

.total-row.discount {
  color: #16a34a;
}

.total-row.grand-total {
  font-weight: 700;
  font-size: 1rem;
  border-top: 1px solid var(--surface-border);
  padding-top: 0.5rem;
  margin-top: 0.25rem;
}

.people-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}

@media (max-width: 768px) {
  .people-row {
    grid-template-columns: 1fr;
  }
}

.person-name {
  font-weight: 600;
  color: #0f172a;
}

.person-detail {
  font-size: 0.85rem;
  color: #64748b;
  margin-top: 0.25rem;
}

.order-timeline :deep(.p-timeline-event-content) {
  padding-bottom: 1.25rem;
}

.timeline-entry {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.timeline-date {
  font-size: 0.75rem;
  color: #64748b;
}

.timeline-note {
  font-size: 0.8rem;
  color: #334155;
  font-style: italic;
}

.order-notes {
  font-size: 0.9rem;
  color: #334155;
  line-height: 1.5;
}

.loading-state {
  text-align: center;
  padding: 3rem;
  color: #64748b;
}
</style>
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/views/orders/OrderDetailView.vue
git commit -m "feat(admin-web): add order detail view with status transitions, timeline, items"
```

---

### Task 11: Analytics API Module

**Files:**
- Create: `apps/admin-web/src/api/analytics.api.ts`

- [ ] **Step 1: Create analytics API module**

Create `apps/admin-web/src/api/analytics.api.ts`:

```typescript
import api from './client';

export interface DashboardKPIs {
  totalOrders: number;
  totalRevenue: number;
  totalCustomers: number;
  totalVendors: number;
  totalDrivers: number;
  ordersToday: number;
  revenueToday: number;
  averageOrderValue: number;
  averageDeliveryTime: number;
}

export interface TimeSeriesPoint {
  date: string;
  value: number;
}

export interface TopVendor {
  vendorId: string;
  vendorName: string;
  totalOrders: number;
  totalRevenue: number;
}

export interface TopProduct {
  productId: string;
  productName: string;
  vendorName: string;
  totalQuantity: number;
  totalRevenue: number;
}

export const analyticsApi = {
  getDashboard: () =>
    api.get<{ data: DashboardKPIs }>('/api/v1/analytics/dashboard'),

  getTimeSeries: (params: { metric: string; period: string; from?: string; to?: string }) =>
    api.get<{ data: TimeSeriesPoint[] }>('/api/v1/analytics/reports/time-series', { params }),

  getTopVendors: (params?: { limit?: number }) =>
    api.get<{ data: TopVendor[] }>('/api/v1/analytics/reports/top-vendors', { params }),

  getTopProducts: (params?: { limit?: number }) =>
    api.get<{ data: TopProduct[] }>('/api/v1/analytics/reports/top-products', { params }),
};
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/api/analytics.api.ts
git commit -m "feat(admin-web): add analytics API module"
```

---

### Task 12: Upgrade Dashboard with Real KPIs and Charts

**Files:**
- Modify: `apps/admin-web/src/views/dashboard/DashboardView.vue`

- [ ] **Step 1: Rewrite dashboard with analytics KPIs and charts**

Replace `apps/admin-web/src/views/dashboard/DashboardView.vue` entirely:

```vue
<script setup lang="ts">
import { onMounted, ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Card from 'primevue/card';
import Chart from 'primevue/chart';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import { useAuthStore } from '@/stores/auth';
import { analyticsApi, type DashboardKPIs, type TimeSeriesPoint, type TopVendor } from '@/api/analytics.api';

const { t } = useI18n();
const auth = useAuthStore();

const kpis = ref<DashboardKPIs | null>(null);
const ordersTrend = ref<TimeSeriesPoint[]>([]);
const revenueTrend = ref<TimeSeriesPoint[]>([]);
const topVendors = ref<TopVendor[]>([]);
const trendPeriod = ref('7d');
const loading = ref(true);

const periodOptions = [
  { label: '7 Days', value: '7d' },
  { label: '30 Days', value: '30d' },
  { label: '90 Days', value: '90d' },
];

const stats = computed(() => {
  if (!kpis.value) return [];
  return [
    {
      label: t('dashboard.ordersToday'),
      value: kpis.value.ordersToday,
      icon: 'pi pi-shopping-cart',
      bg: 'linear-gradient(135deg, #FF5E1F 0%, #F04205 100%)',
      shadow: 'rgba(255, 94, 31, 0.3)',
    },
    {
      label: t('dashboard.revenueToday'),
      value: `${kpis.value.revenueToday.toFixed(0)} SAR`,
      icon: 'pi pi-wallet',
      bg: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
      shadow: 'rgba(16, 185, 129, 0.3)',
    },
    {
      label: t('dashboard.totalCustomers'),
      value: kpis.value.totalCustomers,
      icon: 'pi pi-users',
      bg: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
      shadow: 'rgba(59, 130, 246, 0.3)',
    },
    {
      label: t('dashboard.avgOrderValue'),
      value: `${kpis.value.averageOrderValue.toFixed(0)} SAR`,
      icon: 'pi pi-chart-line',
      bg: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
      shadow: 'rgba(139, 92, 246, 0.3)',
    },
  ];
});

const ordersChartData = computed(() => ({
  labels: ordersTrend.value.map(p => new Date(p.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })),
  datasets: [{
    label: t('dashboard.orders'),
    data: ordersTrend.value.map(p => p.value),
    fill: true,
    borderColor: '#FF5E1F',
    backgroundColor: 'rgba(255, 94, 31, 0.08)',
    tension: 0.4,
  }],
}));

const revenueChartData = computed(() => ({
  labels: revenueTrend.value.map(p => new Date(p.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })),
  datasets: [{
    label: t('dashboard.revenue'),
    data: revenueTrend.value.map(p => p.value),
    fill: true,
    borderColor: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    tension: 0.4,
  }],
}));

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { display: false } },
    y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.04)' } },
  },
};

async function loadTrends() {
  const [orders, revenue] = await Promise.all([
    analyticsApi.getTimeSeries({ metric: 'orders', period: trendPeriod.value }),
    analyticsApi.getTimeSeries({ metric: 'revenue', period: trendPeriod.value }),
  ]);
  ordersTrend.value = orders.data.data;
  revenueTrend.value = revenue.data.data;
}

onMounted(async () => {
  try {
    const [kpisRes, vendorsRes] = await Promise.all([
      analyticsApi.getDashboard(),
      analyticsApi.getTopVendors({ limit: 5 }),
    ]);
    kpis.value = kpisRes.data.data;
    topVendors.value = vendorsRes.data.data;
    await loadTrends();
  } catch {
    // fallback to empty state
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="dashboard">
    <!-- Page Header -->
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('dashboard.title') }}</h1>
        <p class="page-subtitle">
          {{ t('dashboard.welcome', { name: auth.userDisplayName || t('app.admin') }) }}
        </p>
      </div>
      <Select
        v-model="trendPeriod"
        :options="periodOptions"
        optionLabel="label"
        optionValue="value"
        @change="loadTrends"
        class="period-select"
      />
    </div>

    <!-- Stats Grid -->
    <div v-if="kpis" class="stats-grid">
      <div v-for="stat in stats" :key="stat.label" class="stat-card">
        <div class="stat-icon-wrap" :style="{ background: stat.bg, boxShadow: `0 8px 24px ${stat.shadow}` }">
          <i :class="stat.icon" />
        </div>
        <div class="stat-body">
          <span class="stat-value">{{ stat.value }}</span>
          <span class="stat-label">{{ stat.label }}</span>
        </div>
      </div>
    </div>

    <!-- Charts Row -->
    <div class="charts-row">
      <Card class="chart-card">
        <template #title>{{ t('dashboard.ordersTrend') }}</template>
        <template #content>
          <div class="chart-container">
            <Chart type="line" :data="ordersChartData" :options="chartOptions" />
          </div>
        </template>
      </Card>
      <Card class="chart-card">
        <template #title>{{ t('dashboard.revenueTrend') }}</template>
        <template #content>
          <div class="chart-container">
            <Chart type="line" :data="revenueChartData" :options="chartOptions" />
          </div>
        </template>
      </Card>
    </div>

    <!-- Top Vendors -->
    <Card class="top-vendors-card">
      <template #title>{{ t('dashboard.topVendors') }}</template>
      <template #content>
        <DataTable :value="topVendors" stripedRows>
          <Column field="vendorName" :header="t('vendors.name')" />
          <Column field="totalOrders" :header="t('vendors.orders')" />
          <Column field="totalRevenue" :header="t('dashboard.revenue')">
            <template #body="{ data }">{{ data.totalRevenue.toFixed(0) }} SAR</template>
          </Column>
        </DataTable>
      </template>
    </Card>
  </div>
</template>

<style scoped>
.dashboard {
  max-width: 1200px;
}

.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 2rem;
  gap: 1rem;
  flex-wrap: wrap;
}

.page-title {
  font-size: 1.75rem;
  font-weight: 800;
  color: #0f172a;
  letter-spacing: -0.025em;
}

.page-subtitle {
  color: #64748b;
  font-size: 0.95rem;
  margin-top: 0.25rem;
}

.period-select {
  min-width: 130px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1.25rem;
  margin-bottom: 1.75rem;
}

.stat-card {
  background: white;
  border: 1px solid var(--surface-border);
  border-radius: 14px;
  padding: 1.5rem;
  display: flex;
  align-items: center;
  gap: 1.25rem;
  transition: all 0.2s ease;
}

.stat-card:hover {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.06);
  transform: translateY(-2px);
}

.stat-icon-wrap {
  width: 52px;
  height: 52px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-size: 1.25rem;
  flex-shrink: 0;
}

.stat-body {
  display: flex;
  flex-direction: column;
}

.stat-value {
  font-size: 1.75rem;
  font-weight: 800;
  color: #0f172a;
  line-height: 1;
  letter-spacing: -0.03em;
}

.stat-label {
  font-size: 0.8rem;
  color: #64748b;
  font-weight: 500;
  margin-top: 0.35rem;
}

.charts-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.25rem;
  margin-bottom: 1.75rem;
}

@media (max-width: 991px) {
  .charts-row {
    grid-template-columns: 1fr;
  }
}

.chart-container {
  height: 250px;
  position: relative;
}

.top-vendors-card {
  margin-bottom: 1.5rem;
}
</style>
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/views/dashboard/DashboardView.vue
git commit -m "feat(admin-web): upgrade dashboard with analytics KPIs, line charts, top vendors"
```

---

### Task 13: Register Routes and Update Navigation

**Files:**
- Modify: `apps/admin-web/src/router/index.ts`
- Modify: `apps/admin-web/src/layouts/AdminLayout.vue`

- [ ] **Step 1: Add vendor and order routes**

Replace `apps/admin-web/src/router/index.ts`:

```typescript
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/auth/LoginView.vue'),
    meta: { guest: true },
  },
  {
    path: '/',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/views/dashboard/DashboardView.vue'),
      },
      {
        path: 'tenants',
        name: 'tenants',
        component: () => import('@/views/tenants/TenantsListView.vue'),
        meta: { role: 'PLATFORM_SUPER_ADMIN' },
      },
      {
        path: 'tenant-config',
        name: 'tenant-config',
        component: () => import('@/views/tenants/TenantConfigView.vue'),
      },
      {
        path: 'zones',
        name: 'zones',
        component: () => import('@/views/geography/ZonesView.vue'),
      },
      {
        path: 'vendors',
        name: 'vendors',
        component: () => import('@/views/vendors/VendorsListView.vue'),
      },
      {
        path: 'vendors/:id',
        name: 'vendor-detail',
        component: () => import('@/views/vendors/VendorDetailView.vue'),
      },
      {
        path: 'orders',
        name: 'orders',
        component: () => import('@/views/orders/OrdersListView.vue'),
      },
      {
        path: 'orders/:id',
        name: 'order-detail',
        component: () => import('@/views/orders/OrderDetailView.vue'),
      },
    ],
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (!auth.user && auth.accessToken) {
    await auth.init();
  }

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if (to.meta.guest && auth.isAuthenticated) {
    return { name: 'dashboard' };
  }

  if (to.meta.role && auth.user?.role !== to.meta.role) {
    return { name: 'dashboard' };
  }
});

export default router;
```

- [ ] **Step 2: Update sidebar navigation in AdminLayout.vue**

In `apps/admin-web/src/layouts/AdminLayout.vue`, update the `navGroups` computed property in the `<script setup>` section:

```typescript
const navGroups = computed(() => {
  const main = [
    { label: t('nav.dashboard'), icon: 'pi pi-th-large', to: '/', exact: true },
  ];

  if (isSuperAdmin.value) {
    main.push({ label: t('nav.tenants'), icon: 'pi pi-building', to: '/tenants', exact: false });
  }

  const operations = [
    { label: t('nav.orders'), icon: 'pi pi-shopping-cart', to: '/orders', exact: false },
    { label: t('nav.vendors'), icon: 'pi pi-shop', to: '/vendors', exact: false },
  ];

  const management = [
    { label: t('nav.tenantConfig'), icon: 'pi pi-sliders-h', to: '/tenant-config', exact: false },
    { label: t('nav.zones'), icon: 'pi pi-map', to: '/zones', exact: false },
  ];

  return [
    { title: '', items: main },
    { title: locale.value === 'ar' ? 'العمليات' : 'Operations', items: operations },
    { title: locale.value === 'ar' ? 'الإدارة' : 'Management', items: management },
  ];
});
```

- [ ] **Step 3: Commit**

```bash
git add apps/admin-web/src/router/index.ts apps/admin-web/src/layouts/AdminLayout.vue
git commit -m "feat(admin-web): add vendor/order routes and operations nav group"
```

---

### Task 14: Update i18n Files

**Files:**
- Modify: `apps/admin-web/src/i18n/en.json`
- Modify: `apps/admin-web/src/i18n/ar.json`

- [ ] **Step 1: Update English translations**

Replace `apps/admin-web/src/i18n/en.json` with full content including vendors and orders:

```json
{
  "app": {
    "name": "Delivary",
    "admin": "Admin Panel",
    "loading": "Loading..."
  },
  "nav": {
    "dashboard": "Dashboard",
    "tenants": "Tenants",
    "tenantConfig": "Platform Settings",
    "zones": "Delivery Zones",
    "vendors": "Vendors",
    "orders": "Orders",
    "drivers": "Drivers",
    "customers": "Customers",
    "settings": "Settings"
  },
  "auth": {
    "login": "Login",
    "logout": "Logout",
    "phone": "Phone Number",
    "email": "Email",
    "password": "Password",
    "otp": "Verification Code",
    "sendOtp": "Send Code",
    "verifyOtp": "Verify Code",
    "loginWithEmail": "Login with Email",
    "loginWithPhone": "Login with Phone",
    "welcomeBack": "Welcome Back",
    "loginSubtitle": "Sign in to access the admin panel",
    "invalidCredentials": "Invalid credentials",
    "otpSent": "Verification code sent",
    "otpExpired": "Verification code expired",
    "fullName": "Full Name"
  },
  "dashboard": {
    "title": "Dashboard",
    "welcome": "Welcome, {name}",
    "ordersToday": "Orders Today",
    "revenueToday": "Revenue Today",
    "totalCustomers": "Total Customers",
    "avgOrderValue": "Avg Order Value",
    "ordersTrend": "Orders Trend",
    "revenueTrend": "Revenue Trend",
    "topVendors": "Top Vendors",
    "orders": "Orders",
    "revenue": "Revenue"
  },
  "vendors": {
    "title": "Vendors",
    "subtitle": "Manage vendor accounts and KYC",
    "name": "Name",
    "nameEn": "Name (English)",
    "nameAr": "Name (Arabic)",
    "type": "Type",
    "status": "Status",
    "commission": "Commission",
    "rating": "Rating",
    "orders": "Orders",
    "contactPhone": "Phone",
    "contactEmail": "Email",
    "isHalal": "Halal Certified",
    "description": "Description",
    "descriptionEn": "Description (English)",
    "descriptionAr": "Description (Arabic)",
    "search": "Search vendors...",
    "filterStatus": "Status",
    "filterType": "Type",
    "create": "Add Vendor",
    "created": "Vendor created successfully",
    "noResults": "No vendors found",
    "noRating": "No rating yet",
    "details": "Details",
    "branches": "Branches",
    "noBranches": "No branches yet",
    "approve": "Approve KYC",
    "suspend": "Suspend",
    "reactivate": "Reactivate",
    "kycPending": "This vendor is pending KYC verification. Review documents before approving.",
    "confirmStatusChange": "Confirm Status Change",
    "confirmStatusMsg": "Change vendor status to {status}?",
    "statusUpdated": "Vendor status updated"
  },
  "orders": {
    "title": "Orders",
    "subtitle": "Monitor and manage all orders",
    "order": "Order",
    "orderNumber": "Order #",
    "customer": "Customer",
    "vendor": "Vendor",
    "driver": "Driver",
    "status": "Status",
    "total": "Total",
    "payment": "Payment",
    "date": "Date",
    "search": "Search by order # or customer...",
    "filterStatus": "Status",
    "noResults": "No orders found",
    "items": "Items",
    "product": "Product",
    "qty": "Qty",
    "unitPrice": "Unit Price",
    "itemTotal": "Total",
    "subtotal": "Subtotal",
    "deliveryFee": "Delivery Fee",
    "discount": "Discount",
    "grandTotal": "Grand Total",
    "express": "Express",
    "noDriver": "Not assigned",
    "timeline": "Status Timeline",
    "notes": "Special Notes",
    "cancel": "Cancel Order",
    "cancelled": "Order cancelled",
    "statusUpdated": "Order status updated",
    "confirmTransition": "Confirm Status Change",
    "confirmTransitionMsg": "Move order to {status}?",
    "confirmCancel": "Cancel Order",
    "confirmCancelMsg": "Are you sure you want to cancel this order? This cannot be undone."
  },
  "tenants": {
    "title": "Tenant Management",
    "name": "Name",
    "slug": "Slug",
    "status": "Status",
    "plan": "Plan",
    "createdAt": "Created",
    "actions": "Actions",
    "view": "View",
    "edit": "Edit",
    "suspend": "Suspend",
    "activate": "Activate",
    "search": "Search tenants...",
    "noResults": "No tenants found",
    "statuses": {
      "TRIAL": "Trial",
      "ACTIVE": "Active",
      "PAST_DUE": "Past Due",
      "SUSPENDED": "Suspended",
      "CANCELLED": "Cancelled"
    },
    "plans": {
      "STARTER": "Starter",
      "GROWTH": "Growth",
      "PRO": "Pro",
      "ENTERPRISE": "Enterprise"
    }
  },
  "tenantConfig": {
    "title": "Platform Settings",
    "branding": "Branding",
    "general": "General Settings",
    "primaryColor": "Primary Color",
    "accentColor": "Accent Color",
    "logoUrl": "Logo URL",
    "defaultLanguage": "Default Language",
    "defaultCountry": "Default Country",
    "save": "Save",
    "saved": "Saved successfully"
  },
  "zones": {
    "title": "Delivery Zones",
    "name": "Name",
    "code": "Code",
    "city": "City",
    "status": "Status",
    "deliveryFee": "Delivery Fee",
    "minOrder": "Min Order",
    "surge": "Surge Multiplier",
    "create": "Add Zone",
    "edit": "Edit Zone",
    "delete": "Delete Zone",
    "active": "Active",
    "inactive": "Inactive",
    "noZones": "No delivery zones found"
  },
  "common": {
    "save": "Save",
    "cancel": "Cancel",
    "delete": "Delete",
    "edit": "Edit",
    "create": "Create",
    "all": "All",
    "search": "Search...",
    "loading": "Loading...",
    "noData": "No data available",
    "confirm": "Confirm",
    "back": "Back",
    "next": "Next",
    "yes": "Yes",
    "no": "No",
    "error": "An error occurred",
    "success": "Operation successful",
    "actions": "Actions",
    "language": "Language",
    "arabic": "العربية",
    "english": "English"
  }
}
```

- [ ] **Step 2: Update Arabic translations**

Replace `apps/admin-web/src/i18n/ar.json`:

```json
{
  "app": {
    "name": "ديلفري",
    "admin": "لوحة التحكم",
    "loading": "جاري التحميل..."
  },
  "nav": {
    "dashboard": "الرئيسية",
    "tenants": "المستأجرين",
    "tenantConfig": "إعدادات المنصة",
    "zones": "مناطق التوصيل",
    "vendors": "المتاجر",
    "orders": "الطلبات",
    "drivers": "السائقين",
    "customers": "العملاء",
    "settings": "الإعدادات"
  },
  "auth": {
    "login": "تسجيل الدخول",
    "logout": "تسجيل الخروج",
    "phone": "رقم الهاتف",
    "email": "البريد الإلكتروني",
    "password": "كلمة المرور",
    "otp": "رمز التحقق",
    "sendOtp": "إرسال الرمز",
    "verifyOtp": "تحقق من الرمز",
    "loginWithEmail": "دخول بالبريد الإلكتروني",
    "loginWithPhone": "دخول برقم الهاتف",
    "welcomeBack": "مرحباً بعودتك",
    "loginSubtitle": "سجّل دخولك للوصول إلى لوحة التحكم",
    "invalidCredentials": "بيانات الدخول غير صحيحة",
    "otpSent": "تم إرسال رمز التحقق",
    "otpExpired": "انتهت صلاحية رمز التحقق",
    "fullName": "الاسم الكامل"
  },
  "dashboard": {
    "title": "الرئيسية",
    "welcome": "مرحباً، {name}",
    "ordersToday": "طلبات اليوم",
    "revenueToday": "إيرادات اليوم",
    "totalCustomers": "إجمالي العملاء",
    "avgOrderValue": "متوسط قيمة الطلب",
    "ordersTrend": "اتجاه الطلبات",
    "revenueTrend": "اتجاه الإيرادات",
    "topVendors": "أفضل المتاجر",
    "orders": "الطلبات",
    "revenue": "الإيرادات"
  },
  "vendors": {
    "title": "المتاجر",
    "subtitle": "إدارة حسابات المتاجر والتحقق",
    "name": "الاسم",
    "nameEn": "الاسم (إنجليزي)",
    "nameAr": "الاسم (عربي)",
    "type": "النوع",
    "status": "الحالة",
    "commission": "العمولة",
    "rating": "التقييم",
    "orders": "الطلبات",
    "contactPhone": "الهاتف",
    "contactEmail": "البريد الإلكتروني",
    "isHalal": "شهادة حلال",
    "description": "الوصف",
    "descriptionEn": "الوصف (إنجليزي)",
    "descriptionAr": "الوصف (عربي)",
    "search": "بحث في المتاجر...",
    "filterStatus": "الحالة",
    "filterType": "النوع",
    "create": "إضافة متجر",
    "created": "تم إنشاء المتجر بنجاح",
    "noResults": "لا توجد متاجر",
    "noRating": "لا يوجد تقييم",
    "details": "التفاصيل",
    "branches": "الفروع",
    "noBranches": "لا توجد فروع",
    "approve": "اعتماد التحقق",
    "suspend": "تعليق",
    "reactivate": "إعادة تفعيل",
    "kycPending": "هذا المتجر بانتظار التحقق. راجع المستندات قبل الاعتماد.",
    "confirmStatusChange": "تأكيد تغيير الحالة",
    "confirmStatusMsg": "تغيير حالة المتجر إلى {status}؟",
    "statusUpdated": "تم تحديث حالة المتجر"
  },
  "orders": {
    "title": "الطلبات",
    "subtitle": "متابعة وإدارة جميع الطلبات",
    "order": "طلب",
    "orderNumber": "رقم الطلب",
    "customer": "العميل",
    "vendor": "المتجر",
    "driver": "السائق",
    "status": "الحالة",
    "total": "الإجمالي",
    "payment": "الدفع",
    "date": "التاريخ",
    "search": "بحث برقم الطلب أو اسم العميل...",
    "filterStatus": "الحالة",
    "noResults": "لا توجد طلبات",
    "items": "المنتجات",
    "product": "المنتج",
    "qty": "الكمية",
    "unitPrice": "سعر الوحدة",
    "itemTotal": "الإجمالي",
    "subtotal": "المجموع الفرعي",
    "deliveryFee": "رسوم التوصيل",
    "discount": "الخصم",
    "grandTotal": "الإجمالي الكلي",
    "express": "سريع",
    "noDriver": "لم يُعيّن",
    "timeline": "سجل الحالة",
    "notes": "ملاحظات خاصة",
    "cancel": "إلغاء الطلب",
    "cancelled": "تم إلغاء الطلب",
    "statusUpdated": "تم تحديث حالة الطلب",
    "confirmTransition": "تأكيد تغيير الحالة",
    "confirmTransitionMsg": "نقل الطلب إلى {status}؟",
    "confirmCancel": "إلغاء الطلب",
    "confirmCancelMsg": "هل أنت متأكد من إلغاء هذا الطلب؟ لا يمكن التراجع."
  },
  "tenants": {
    "title": "إدارة المستأجرين",
    "name": "الاسم",
    "slug": "المعرّف",
    "status": "الحالة",
    "plan": "الخطة",
    "createdAt": "تاريخ الإنشاء",
    "actions": "إجراءات",
    "view": "عرض",
    "edit": "تعديل",
    "suspend": "تعليق",
    "activate": "تفعيل",
    "search": "بحث في المستأجرين...",
    "noResults": "لا يوجد مستأجرين",
    "statuses": {
      "TRIAL": "تجريبي",
      "ACTIVE": "نشط",
      "PAST_DUE": "متأخر",
      "SUSPENDED": "معلّق",
      "CANCELLED": "ملغى"
    },
    "plans": {
      "STARTER": "مبتدئ",
      "GROWTH": "نمو",
      "PRO": "احترافي",
      "ENTERPRISE": "مؤسسي"
    }
  },
  "tenantConfig": {
    "title": "إعدادات المنصة",
    "branding": "الهوية البصرية",
    "general": "إعدادات عامة",
    "primaryColor": "اللون الرئيسي",
    "accentColor": "اللون الثانوي",
    "logoUrl": "رابط الشعار",
    "defaultLanguage": "اللغة الافتراضية",
    "defaultCountry": "الدولة الافتراضية",
    "save": "حفظ",
    "saved": "تم الحفظ بنجاح"
  },
  "zones": {
    "title": "مناطق التوصيل",
    "name": "الاسم",
    "code": "الرمز",
    "city": "المدينة",
    "status": "الحالة",
    "deliveryFee": "رسوم التوصيل",
    "minOrder": "الحد الأدنى",
    "surge": "معامل الذروة",
    "create": "إضافة منطقة",
    "edit": "تعديل المنطقة",
    "delete": "حذف المنطقة",
    "active": "نشطة",
    "inactive": "غير نشطة",
    "noZones": "لا توجد مناطق توصيل"
  },
  "common": {
    "save": "حفظ",
    "cancel": "إلغاء",
    "delete": "حذف",
    "edit": "تعديل",
    "create": "إنشاء",
    "all": "الكل",
    "search": "بحث...",
    "loading": "جاري التحميل...",
    "noData": "لا توجد بيانات",
    "confirm": "تأكيد",
    "back": "رجوع",
    "next": "التالي",
    "yes": "نعم",
    "no": "لا",
    "error": "حدث خطأ",
    "success": "تمت العملية بنجاح",
    "actions": "إجراءات",
    "language": "اللغة",
    "arabic": "العربية",
    "english": "English"
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/admin-web/src/i18n/
git commit -m "feat(admin-web): add vendors and orders i18n translations (EN/AR)"
```

---

### Task 15: Register PrimeVue Services (Toast, ConfirmDialog)

**Files:**
- Modify: `apps/admin-web/src/main.ts`

- [ ] **Step 1: Update main.ts to register required PrimeVue services**

Replace `apps/admin-web/src/main.ts`:

```typescript
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import PrimeVue from 'primevue/config';
import Aura from '@primevue/themes/aura';
import ToastService from 'primevue/toastservice';
import ConfirmationService from 'primevue/confirmationservice';
import Tooltip from 'primevue/tooltip';
import 'primeicons/primeicons.css';

import App from './App.vue';
import router from './router';
import { i18n } from './i18n';
import './style.css';

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(i18n);
app.use(PrimeVue, {
  theme: {
    preset: Aura,
    options: {
      prefix: 'p',
      darkModeSelector: '.dark-mode',
    },
  },
});
app.use(ToastService);
app.use(ConfirmationService);
app.directive('tooltip', Tooltip);

app.mount('#app');
```

- [ ] **Step 2: Verify build compiles**

```bash
cd apps/admin-web && npx vue-tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add apps/admin-web/src/main.ts
git commit -m "feat(admin-web): register ToastService, ConfirmationService, Tooltip directive"
```

---

### Task 16: Final Verification

- [ ] **Step 1: Run type check**

```bash
cd apps/admin-web && npx vue-tsc --noEmit
```

Fix any type errors that appear.

- [ ] **Step 2: Run dev server and verify**

```bash
cd apps/admin-web && npm run dev
```

Verify:
- Login page loads
- After login, dashboard shows KPI cards and charts
- Sidebar shows "Operations" group with Orders and Vendors links
- `/vendors` shows DataTable with filters
- Clicking a vendor row navigates to detail with KYC approve button
- `/orders` shows DataTable with status filter
- Clicking an order shows detail with timeline and status transition buttons
- Arabic language toggle works, layout flips RTL

- [ ] **Step 3: Commit any fixes**

```bash
git add -A && git commit -m "fix(admin-web): resolve type and build issues from Phase 1"
```

---

## Summary

This plan adds:
- **2 shared composables** (pagination, toast)
- **2 shared components** (StatusBadge, PageHeader)
- **3 API modules** (vendors, orders, analytics)
- **2 Pinia stores** (vendors, orders)
- **4 new views** (vendors list, vendor detail, orders list, order detail)
- **Upgraded dashboard** with real KPIs and Chart.js charts
- **Full i18n** (EN/AR) for all new content
- **4 new routes** with sidebar navigation

After this plan, move to Phase 2: Drivers, Customers, and expanded Analytics.

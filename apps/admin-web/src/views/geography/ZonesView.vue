<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from 'primevue/usetoast';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Tag from 'primevue/tag';
import Button from 'primevue/button';
import { geographyApi, type DeliveryZone } from '@/api/geography.api';

const { t, locale } = useI18n();
const toast = useToast();

const zones = ref<DeliveryZone[]>([]);
const loading = ref(false);

function zoneName(zone: DeliveryZone) {
  return locale.value === 'ar' ? zone.nameAr : zone.nameEn;
}

async function fetchZones() {
  loading.value = true;
  try {
    const res = await geographyApi.getZones();
    zones.value = res.data.data;
  } catch {
    toast.add({ severity: 'error', summary: t('common.error'), life: 3000 });
  } finally {
    loading.value = false;
  }
}

onMounted(fetchZones);
</script>

<template>
  <div class="zones-page">
    <div class="page-header">
      <h1 class="page-title font-display">{{ t('zones.title') }}</h1>
    </div>

    <DataTable
      :value="zones"
      :loading="loading"
      paginator
      :rows="10"
      stripedRows
      removableSort
      class="zones-table"
    >
      <template #empty>{{ t('zones.noZones') }}</template>

      <Column :header="t('zones.name')" sortable>
        <template #body="{ data }">{{ zoneName(data) }}</template>
      </Column>
      <Column field="code" :header="t('zones.code')" sortable />
      <Column field="status" :header="t('zones.status')" sortable>
        <template #body="{ data }">
          <Tag
            :value="data.status === 'ACTIVE' ? t('zones.active') : t('zones.inactive')"
            :severity="data.status === 'ACTIVE' ? 'success' : 'secondary'"
          />
        </template>
      </Column>
      <Column field="baseDeliveryFee" :header="t('zones.deliveryFee')" sortable>
        <template #body="{ data }"><span class="num">{{ Number(data.baseDeliveryFee).toFixed(2) }}</span></template>
      </Column>
      <Column field="minOrderValue" :header="t('zones.minOrder')" sortable>
        <template #body="{ data }"><span class="num">{{ Number(data.minOrderValue).toFixed(2) }}</span></template>
      </Column>
      <Column field="surgeMultiplier" :header="t('zones.surge')" sortable>
        <template #body="{ data }"><span class="num">{{ Number(data.surgeMultiplier).toFixed(1) }}x</span></template>
      </Column>
      <Column :header="t('tenants.actions')">
        <template #body>
          <Button icon="pi pi-pencil" text rounded :title="t('zones.edit')" />
        </template>
      </Column>
    </DataTable>
  </div>
</template>

<style scoped>
.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
}

.page-title {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
}

.zones-table {
  background: var(--surface-card);
  border-radius: 12px;
  overflow: hidden;
}
</style>

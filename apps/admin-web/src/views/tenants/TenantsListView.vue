<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from 'primevue/usetoast';
import { useConfirm } from 'primevue/useconfirm';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Tag from 'primevue/tag';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import { useTenantStore } from '@/stores/tenant';

const { t } = useI18n();
const toast = useToast();
const confirm = useConfirm();
const tenantStore = useTenantStore();

const searchQuery = ref('');

function statusSeverity(status: string) {
  const map: Record<string, string> = {
    ACTIVE: 'success',
    TRIAL: 'info',
    PAST_DUE: 'warn',
    SUSPENDED: 'danger',
    CANCELLED: 'secondary',
  };
  return map[status] || 'secondary';
}

function planSeverity(plan: string) {
  const map: Record<string, string> = {
    STARTER: 'secondary',
    GROWTH: 'info',
    PRO: 'success',
    ENTERPRISE: 'warn',
  };
  return map[plan] || 'secondary';
}

function toggleTenantStatus(tenant: { id: string; status: string; name: string }) {
  const newStatus = tenant.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
  const action = newStatus === 'SUSPENDED' ? t('tenants.suspend') : t('tenants.activate');

  confirm.require({
    message: `${action}: ${tenant.name}?`,
    header: t('common.confirm'),
    icon: 'pi pi-exclamation-triangle',
    accept: async () => {
      try {
        await tenantStore.updateTenant(tenant.id, { status: newStatus } as never);
        toast.add({ severity: 'success', summary: t('common.success'), life: 3000 });
      } catch {
        toast.add({ severity: 'error', summary: t('common.error'), life: 3000 });
      }
    },
  });
}

onMounted(() => {
  tenantStore.fetchAllTenants();
});
</script>

<template>
  <div class="tenants-page">
    <div class="page-header">
      <h1 class="page-title font-display">{{ t('tenants.title') }}</h1>
    </div>

    <DataTable
      :value="tenantStore.tenantsList"
      :loading="tenantStore.loading"
      :globalFilterFields="['name', 'slug', 'status']"
      :globalFilter="searchQuery"
      paginator
      :rows="10"
      stripedRows
      removableSort
      class="tenants-table"
    >
      <template #header>
        <div class="table-header">
          <IconField>
            <InputIcon class="pi pi-search" />
            <InputText v-model="searchQuery" :placeholder="t('tenants.search')" />
          </IconField>
        </div>
      </template>

      <template #empty>{{ t('tenants.noResults') }}</template>

      <Column field="name" :header="t('tenants.name')" sortable />
      <Column field="slug" :header="t('tenants.slug')" sortable />
      <Column field="status" :header="t('tenants.status')" sortable>
        <template #body="{ data }">
          <Tag
            :value="t(`tenants.statuses.${data.status}`)"
            :severity="statusSeverity(data.status)"
          />
        </template>
      </Column>
      <Column field="planTier" :header="t('tenants.plan')" sortable>
        <template #body="{ data }">
          <Tag
            :value="t(`tenants.plans.${data.planTier}`)"
            :severity="planSeverity(data.planTier)"
          />
        </template>
      </Column>
      <Column field="createdAt" :header="t('tenants.createdAt')" sortable>
        <template #body="{ data }">
          <span class="num">{{ new Date(data.createdAt).toLocaleDateString() }}</span>
        </template>
      </Column>
      <Column :header="t('tenants.actions')">
        <template #body="{ data }">
          <Button
            :icon="data.status === 'SUSPENDED' ? 'pi pi-play' : 'pi pi-pause'"
            :severity="data.status === 'SUSPENDED' ? 'success' : 'warn'"
            text
            rounded
            :title="data.status === 'SUSPENDED' ? t('tenants.activate') : t('tenants.suspend')"
            @click="toggleTenantStatus(data)"
          />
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

.table-header {
  display: flex;
  justify-content: flex-end;
}

.tenants-table {
  background: var(--surface-card);
  border-radius: 12px;
  overflow: hidden;
}
</style>

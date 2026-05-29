<script setup lang="ts">
import { onMounted, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import TabView from 'primevue/tabview';
import TabPanel from 'primevue/tabpanel';
import { useConfirm } from 'primevue/useconfirm';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useCorporateStore } from '@/stores/corporate';
import { useAppToast } from '@/composables/useToast';
import type { CorporateStatus } from '@/api/corporate.api';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const store = useCorporateStore();
const confirm = useConfirm();
const { success, error } = useAppToast();

const accountId = route.params.id as string;
const account = computed(() => store.currentAccount);

const canSuspend = computed(() => account.value?.status === 'ACTIVE');
const canReactivate = computed(() => account.value?.status === 'SUSPENDED');
const canClose = computed(() => account.value?.status === 'SUSPENDED');

async function changeStatus(status: CorporateStatus) {
  confirm.require({
    header: t('corporate.confirmStatusChange'),
    message: t('corporate.confirmStatusMsg', { status }),
    accept: async () => {
      try {
        await store.updateAccountStatus(accountId, status);
        success(t('corporate.statusUpdated'));
      } catch { error(t('common.error')); }
    },
  });
}

onMounted(async () => {
  await store.fetchAccount(accountId);
  await Promise.all([
    store.fetchDepartments(accountId),
    store.fetchMembers(accountId),
    store.fetchInvoices(accountId),
  ]);
});
</script>

<template>
  <div v-if="account">
    <PageHeader :title="account.name" :subtitle="account.contactPerson">
      <template #actions>
        <Button v-if="canSuspend" :label="t('corporate.suspend')" icon="pi pi-ban" severity="danger" outlined @click="changeStatus('SUSPENDED')" />
        <Button v-if="canReactivate" :label="t('corporate.reactivate')" icon="pi pi-replay" severity="success" outlined @click="changeStatus('ACTIVE')" />
        <Button v-if="canClose" :label="t('corporate.close')" icon="pi pi-times" severity="danger" @click="changeStatus('CLOSED')" />
        <Button icon="pi pi-arrow-left" text rounded severity="secondary" @click="router.push('/corporate')" />
      </template>
    </PageHeader>

    <TabView>
      <TabPanel value="0" :header="t('corporate.details')">
        <div class="detail-grid">
          <Card>
            <template #content>
              <div class="detail-rows">
                <div class="detail-row"><span class="detail-label">{{ t('corporate.status') }}</span><StatusBadge :status="account.status" /></div>
                <div class="detail-row"><span class="detail-label">{{ t('corporate.billingEmail') }}</span><span>{{ account.billingEmail }}</span></div>
                <div class="detail-row"><span class="detail-label">{{ t('corporate.contactEmail') }}</span><span>{{ account.contactEmail }}</span></div>
                <div class="detail-row"><span class="detail-label">{{ t('corporate.paymentTerms') }}</span><Tag :value="account.paymentTerms" severity="info" /></div>
                <div class="detail-row"><span class="detail-label">{{ t('corporate.budget') }}</span><span v-if="account.monthlyBudgetCap" class="num">{{ Number(account.monthlyBudgetCap).toLocaleString() }} {{ account.currency }}</span><span v-else class="text-muted">—</span></div>
                <div class="detail-row"><span class="detail-label">{{ t('corporate.perOrderMax') }}</span><span v-if="account.perOrderMaxAmount" class="num">{{ Number(account.perOrderMaxAmount).toLocaleString() }} {{ account.currency }}</span><span v-else class="text-muted">—</span></div>
                <div class="detail-row" v-if="account.registrationNumber"><span class="detail-label">{{ t('corporate.regNumber') }}</span><span>{{ account.registrationNumber }}</span></div>
              </div>
            </template>
          </Card>
        </div>
      </TabPanel>

      <TabPanel value="1" :header="t('corporate.departments')">
        <div v-if="!store.departments.length" class="empty-state">{{ t('corporate.noDepartments') }}</div>
        <div v-else class="dept-grid">
          <Card v-for="dept in store.departments" :key="dept.id">
            <template #content>
              <div class="dept-header">
                <span class="dept-name font-display">{{ dept.name }}</span>
                <Tag :value="dept.code" severity="info" />
              </div>
              <div class="dept-budget" v-if="dept.monthlyBudget">{{ t('corporate.budget') }}: <span class="num">{{ Number(dept.monthlyBudget).toLocaleString() }}</span></div>
              <Tag :value="dept.isActive ? t('common.yes') : t('common.no')" :severity="dept.isActive ? 'success' : 'secondary'" />
            </template>
          </Card>
        </div>
      </TabPanel>

      <TabPanel value="2" :header="t('corporate.members')">
        <DataTable :value="store.members" stripedRows>
          <Column field="user.fullName" :header="t('corporate.memberName')" style="min-width: 150px">
            <template #body="{ data }">{{ data.user?.fullName || data.inviteEmail || data.invitePhone || '—' }}</template>
          </Column>
          <Column field="role" :header="t('corporate.role')" style="min-width: 80px">
            <template #body="{ data }"><Tag :value="data.role" :severity="data.role === 'ADMIN' ? 'warn' : 'info'" /></template>
          </Column>
          <Column field="department.name" :header="t('corporate.department')" style="min-width: 120px">
            <template #body="{ data }">{{ data.department?.name || '—' }}</template>
          </Column>
          <Column field="status" :header="t('corporate.status')" style="min-width: 100px">
            <template #body="{ data }"><StatusBadge :status="data.status" /></template>
          </Column>
          <Column field="monthlySpendingLimit" :header="t('corporate.spendLimit')" style="min-width: 100px">
            <template #body="{ data }">
              <span v-if="data.monthlySpendingLimit" class="num">{{ Number(data.monthlySpendingLimit).toLocaleString() }}</span>
              <span v-else class="text-muted">—</span>
            </template>
          </Column>
          <template #empty><div class="empty-state">{{ t('corporate.noMembers') }}</div></template>
        </DataTable>
      </TabPanel>

      <TabPanel value="3" :header="t('corporate.invoices')">
        <DataTable :value="store.invoices" stripedRows>
          <Column field="invoiceNumber" :header="t('corporate.invoiceNumber')" style="min-width: 140px">
            <template #body="{ data }"><span class="invoice-num num">{{ data.invoiceNumber }}</span></template>
          </Column>
          <Column :header="t('corporate.period')" style="min-width: 180px">
            <template #body="{ data }"><span class="num">{{ new Date(data.periodStart).toLocaleDateString() }} — {{ new Date(data.periodEnd).toLocaleDateString() }}</span></template>
          </Column>
          <Column field="status" :header="t('corporate.status')" style="min-width: 100px">
            <template #body="{ data }"><StatusBadge :status="data.status" /></template>
          </Column>
          <Column field="total" :header="t('corporate.total')" style="min-width: 120px">
            <template #body="{ data }"><span class="num">{{ Number(data.total).toLocaleString() }} {{ data.currency }}</span></template>
          </Column>
          <Column field="dueAt" :header="t('corporate.dueDate')" style="min-width: 120px">
            <template #body="{ data }">
              <span v-if="data.dueAt" class="num">{{ new Date(data.dueAt).toLocaleDateString() }}</span>
              <span v-else class="text-muted">—</span>
            </template>
          </Column>
          <template #empty><div class="empty-state">{{ t('corporate.noInvoices') }}</div></template>
        </DataTable>
      </TabPanel>
    </TabView>
  </div>
  <div v-else class="loading-state"><i class="pi pi-spin pi-spinner" style="font-size: 2rem" /></div>
</template>

<style scoped>
.detail-grid { max-width: 700px; }
.detail-rows { display: flex; flex-direction: column; gap: 0.75rem; }
.detail-row { display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 0; border-bottom: 1px solid var(--surface-border); }
.detail-row:last-child { border-bottom: none; }
.detail-label { font-size: 0.85rem; color: var(--text-color-2); font-weight: 500; }
.text-muted { color: var(--text-color-2); }
.dept-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 1rem; }
.dept-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.5rem; }
.dept-name { font-weight: 600; }
.dept-budget { font-size: 0.85rem; color: var(--text-color-2); margin-bottom: 0.35rem; }
.invoice-num { font-weight: 600; font-family: monospace; }
.empty-state, .loading-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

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
import { useTicketsStore } from '@/stores/tickets';
import { usePagination } from '@/composables/usePagination';
import type { TicketStatus, TicketPriority, TicketCategory } from '@/api/tickets.api';

const { t } = useI18n();
const router = useRouter();
const store = useTicketsStore();
const { page, limit, total, first, setFromMeta } = usePagination();

const statusFilter = ref<TicketStatus | ''>('');
const priorityFilter = ref<TicketPriority | ''>('');
const categoryFilter = ref<TicketCategory | ''>('');

const statusOptions = [
  { label: t('common.all'), value: '' },
  { label: t('tickets.statuses.OPEN'), value: 'OPEN' },
  { label: t('tickets.statuses.IN_PROGRESS'), value: 'IN_PROGRESS' },
  { label: t('tickets.statuses.ESCALATED'), value: 'ESCALATED' },
  { label: t('tickets.statuses.RESOLVED'), value: 'RESOLVED' },
  { label: t('tickets.statuses.CLOSED'), value: 'CLOSED' },
];

const priorityOptions = [
  { label: t('common.all'), value: '' },
  { label: t('tickets.priorities.LOW'), value: 'LOW' },
  { label: t('tickets.priorities.MEDIUM'), value: 'MEDIUM' },
  { label: t('tickets.priorities.HIGH'), value: 'HIGH' },
];

const categoryOptions = [
  { label: t('common.all'), value: '' },
  { label: t('tickets.categories.ORDER_ISSUE'), value: 'ORDER_ISSUE' },
  { label: t('tickets.categories.PAYMENT_ISSUE'), value: 'PAYMENT_ISSUE' },
  { label: t('tickets.categories.DELIVERY_ISSUE'), value: 'DELIVERY_ISSUE' },
  { label: t('tickets.categories.ACCOUNT_ISSUE'), value: 'ACCOUNT_ISSUE' },
  { label: t('tickets.categories.APP_BUG'), value: 'APP_BUG' },
  { label: t('tickets.categories.OTHER'), value: 'OTHER' },
];

const prioritySeverity: Record<string, string> = { HIGH: 'danger', MEDIUM: 'warn', LOW: 'info' };

const ticketStatusMap: Record<string, { label: string; severity: string }> = {
  OPEN: { label: 'Open', severity: 'info' },
  IN_PROGRESS: { label: 'In Progress', severity: 'warn' },
  ESCALATED: { label: 'Escalated', severity: 'danger' },
  RESOLVED: { label: 'Resolved', severity: 'success' },
  CLOSED: { label: 'Closed', severity: 'secondary' },
};

async function loadTickets() {
  await store.fetchTickets({
    page: page.value, limit: limit.value,
    status: statusFilter.value || undefined,
    priority: priorityFilter.value || undefined,
    category: categoryFilter.value || undefined,
  });
  setFromMeta({ total: store.total });
}

function onPage(event: { first: number; rows: number }) {
  first.value = event.first; limit.value = event.rows; loadTickets();
}

function viewTicket(id: string) {
  router.push(`/tickets/${id}`);
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

watch([statusFilter, priorityFilter, categoryFilter], () => { page.value = 1; loadTickets(); });
onMounted(loadTickets);
</script>

<template>
  <div>
    <PageHeader :title="t('tickets.title')" :subtitle="t('tickets.subtitle')" />

    <div class="filters-row">
      <Select v-model="statusFilter" :options="statusOptions" optionLabel="label" optionValue="value" :placeholder="t('tickets.filterStatus')" class="filter-select" />
      <Select v-model="priorityFilter" :options="priorityOptions" optionLabel="label" optionValue="value" :placeholder="t('tickets.filterPriority')" class="filter-select" />
      <Select v-model="categoryFilter" :options="categoryOptions" optionLabel="label" optionValue="value" :placeholder="t('tickets.filterCategory')" class="filter-select" />
    </div>

    <DataTable :value="store.tickets" :loading="store.loading" :lazy="true" :paginator="true" :rows="limit" :totalRecords="total" :first="first" @page="onPage" :rowsPerPageOptions="[10, 20, 50]" stripedRows>
      <Column field="ticketNumber" :header="t('tickets.ticketNumber')" style="min-width: 110px">
        <template #body="{ data }"><span class="ticket-number num">{{ data.ticketNumber }}</span></template>
      </Column>
      <Column field="subject" :header="t('tickets.subject')" style="min-width: 200px">
        <template #body="{ data }"><span class="ticket-subject">{{ data.subject }}</span></template>
      </Column>
      <Column field="category" :header="t('tickets.category')" style="min-width: 130px">
        <template #body="{ data }">{{ t(`tickets.categories.${data.category}`) }}</template>
      </Column>
      <Column field="priority" :header="t('tickets.priority')" style="min-width: 90px">
        <template #body="{ data }"><Tag :value="t(`tickets.priorities.${data.priority}`)" :severity="prioritySeverity[data.priority] || 'secondary'" /></template>
      </Column>
      <Column field="status" :header="t('tickets.status')" style="min-width: 120px">
        <template #body="{ data }"><StatusBadge :status="data.status" :map="ticketStatusMap" /></template>
      </Column>
      <Column field="createdBy" :header="t('tickets.createdBy')" style="min-width: 140px">
        <template #body="{ data }">{{ data.createdBy?.fullName || data.createdBy?.email || '—' }}</template>
      </Column>
      <Column field="assignedTo" :header="t('tickets.assignedTo')" style="min-width: 140px">
        <template #body="{ data }">{{ data.assignedTo?.fullName || t('tickets.unassigned') }}</template>
      </Column>
      <Column field="createdAt" :header="t('tickets.date')" style="min-width: 160px">
        <template #body="{ data }"><span class="num">{{ formatDate(data.createdAt) }}</span></template>
      </Column>
      <Column :header="t('common.actions')" style="min-width: 80px">
        <template #body="{ data }">
          <Button icon="pi pi-eye" text rounded severity="info" @click="viewTicket(data.id)" />
        </template>
      </Column>
      <template #empty><div class="empty-state">{{ t('tickets.noResults') }}</div></template>
    </DataTable>
  </div>
</template>

<style scoped>
.filters-row { display: flex; gap: 0.75rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
.filter-select { min-width: 170px; }
.ticket-number { font-family: 'IBM Plex Mono', monospace; font-weight: 600; color: var(--text-color); }
.ticket-subject { font-weight: 500; }
.empty-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

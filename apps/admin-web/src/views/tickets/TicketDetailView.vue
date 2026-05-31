<script setup lang="ts">
import { onMounted, computed, ref, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import Select from 'primevue/select';
import Checkbox from 'primevue/checkbox';
import Dialog from 'primevue/dialog';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useTicketsStore } from '@/stores/tickets';
import { useAppToast } from '@/composables/useToast';
import type { TicketPriority } from '@/api/tickets.api';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const store = useTicketsStore();
const { success, error } = useAppToast();

const ticketId = route.params.id as string;
const ticket = computed(() => store.currentTicket);

const newMessage = ref('');
const isInternal = ref(false);
const sending = ref(false);
const messagesEnd = ref<HTMLElement>();

const showAssign = ref(false);
const assigneeId = ref('');

const ticketStatusMap: Record<string, { label: string; severity: string }> = {
  OPEN: { label: 'Open', severity: 'info' },
  IN_PROGRESS: { label: 'In Progress', severity: 'warn' },
  ESCALATED: { label: 'Escalated', severity: 'danger' },
  RESOLVED: { label: 'Resolved', severity: 'success' },
  CLOSED: { label: 'Closed', severity: 'secondary' },
};

const priorityOptions: { label: string; value: TicketPriority }[] = [
  { label: t('tickets.priorities.LOW'), value: 'LOW' },
  { label: t('tickets.priorities.MEDIUM'), value: 'MEDIUM' },
  { label: t('tickets.priorities.HIGH'), value: 'HIGH' },
];

const canEscalate = computed(() => ticket.value?.status === 'OPEN' || ticket.value?.status === 'IN_PROGRESS');
const canResolve = computed(() => ticket.value?.status === 'IN_PROGRESS' || ticket.value?.status === 'ESCALATED');
const canClose = computed(() => ticket.value?.status === 'RESOLVED');

async function assignTicket() {
  if (!assigneeId.value) return;
  try {
    await store.assignTicket(ticketId, assigneeId.value);
    success(t('tickets.assigned'));
    showAssign.value = false;
    assigneeId.value = '';
  } catch { error(t('common.error')); }
}

async function escalate() {
  try {
    await store.escalateTicket(ticketId);
    success(t('tickets.escalated'));
  } catch { error(t('common.error')); }
}

async function resolve() {
  try {
    await store.resolveTicket(ticketId);
    success(t('tickets.resolved'));
  } catch { error(t('common.error')); }
}

async function close() {
  try {
    await store.closeTicket(ticketId);
    success(t('tickets.closed'));
  } catch { error(t('common.error')); }
}

async function changePriority(priority: TicketPriority) {
  try {
    await store.updatePriority(ticketId, priority);
    success(t('tickets.priorityUpdated'));
  } catch { error(t('common.error')); }
}

async function sendMsg() {
  if (!newMessage.value.trim()) return;
  sending.value = true;
  try {
    await store.sendMessage(ticketId, newMessage.value, isInternal.value || undefined);
    newMessage.value = '';
    isInternal.value = false;
    await nextTick();
    messagesEnd.value?.scrollIntoView({ behavior: 'smooth' });
  } catch { error(t('common.error')); } finally { sending.value = false; }
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

onMounted(async () => {
  await Promise.all([store.fetchTicket(ticketId), store.fetchMessages(ticketId)]);
});
</script>

<template>
  <div v-if="ticket">
    <PageHeader :title="`#${ticket.ticketNumber}`" :subtitle="ticket.subject">
      <template #actions>
        <Button :label="t('tickets.assign')" icon="pi pi-user-plus" severity="info" outlined @click="showAssign = true" />
        <Button v-if="canEscalate" :label="t('tickets.escalate')" icon="pi pi-arrow-up" severity="warn" outlined @click="escalate" />
        <Button v-if="canResolve" :label="t('tickets.resolve')" icon="pi pi-check" severity="success" @click="resolve" />
        <Button v-if="canClose" :label="t('tickets.close')" icon="pi pi-lock" severity="secondary" outlined @click="close" />
        <Button icon="pi pi-arrow-left" text rounded severity="secondary" @click="router.push('/tickets')" />
      </template>
    </PageHeader>

    <div class="ticket-layout">
      <!-- Sidebar Info -->
      <div class="ticket-sidebar">
        <Card>
          <template #content>
            <div class="info-grid">
              <div class="info-item">
                <span class="info-label">{{ t('tickets.status') }}</span>
                <StatusBadge :status="ticket.status" :map="ticketStatusMap" />
              </div>
              <div class="info-item">
                <span class="info-label">{{ t('tickets.priority') }}</span>
                <Select :modelValue="ticket.priority" :options="priorityOptions" optionLabel="label" optionValue="value" class="w-full" @update:modelValue="changePriority" />
              </div>
              <div class="info-item">
                <span class="info-label">{{ t('tickets.category') }}</span>
                <span>{{ t(`tickets.categories.${ticket.category}`) }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">{{ t('tickets.createdBy') }}</span>
                <span>{{ ticket.createdBy?.fullName || ticket.createdBy?.email || '—' }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">{{ t('tickets.assignedTo') }}</span>
                <span>{{ ticket.assignedTo?.fullName || t('tickets.unassigned') }}</span>
              </div>
              <div v-if="ticket.order" class="info-item">
                <span class="info-label">{{ t('tickets.relatedOrder') }}</span>
                <router-link :to="`/orders/${ticket.orderId}`" class="order-link num">{{ ticket.order.orderNumber }}</router-link>
              </div>
              <div class="info-item">
                <span class="info-label">{{ t('tickets.date') }}</span>
                <span class="num">{{ formatDate(ticket.createdAt) }}</span>
              </div>
              <div v-if="ticket.resolvedAt" class="info-item">
                <span class="info-label">{{ t('tickets.resolvedAt') }}</span>
                <span class="num">{{ formatDate(ticket.resolvedAt) }}</span>
              </div>
              <div v-if="ticket.escalatedAt" class="info-item">
                <span class="info-label">{{ t('tickets.escalatedAt') }}</span>
                <span class="num">{{ formatDate(ticket.escalatedAt) }}</span>
              </div>
            </div>
          </template>
        </Card>

        <Card>
          <template #title><span class="font-display">{{ t('tickets.description') }}</span></template>
          <template #content>
            <p class="description-text">{{ ticket.description }}</p>
          </template>
        </Card>
      </div>

      <!-- Messages Panel -->
      <div class="messages-panel">
        <Card class="messages-card">
          <template #title><span class="font-display">{{ t('tickets.messages') }} (<span class="num">{{ store.messagesTotal }}</span>)</span></template>
          <template #content>
            <div class="messages-list">
              <div v-for="msg in store.messages" :key="msg.id" class="message" :class="{ internal: msg.isInternal }">
                <div class="message-header">
                  <span class="message-sender">{{ msg.sender?.fullName || t('tickets.system') }}</span>
                  <Tag v-if="msg.sender?.role" :value="msg.sender.role.replace(/_/g, ' ')" severity="secondary" class="role-tag" />
                  <Tag v-if="msg.isInternal" :value="t('tickets.internalNote')" severity="warn" class="role-tag" />
                  <span class="message-time num">{{ formatDate(msg.createdAt) }}</span>
                </div>
                <div class="message-body">{{ msg.body }}</div>
              </div>
              <div v-if="!store.messages.length" class="no-messages">{{ t('tickets.noMessages') }}</div>
              <div ref="messagesEnd" />
            </div>

            <div class="message-input">
              <Textarea v-model="newMessage" :placeholder="t('tickets.messagePlaceholder')" rows="3" class="w-full" @keydown.ctrl.enter="sendMsg" />
              <div class="message-actions">
                <div class="internal-toggle">
                  <Checkbox v-model="isInternal" :binary="true" inputId="internal" />
                  <label for="internal">{{ t('tickets.markInternal') }}</label>
                </div>
                <Button :label="t('tickets.send')" icon="pi pi-send" :loading="sending" :disabled="!newMessage.trim()" @click="sendMsg" />
              </div>
            </div>
          </template>
        </Card>
      </div>
    </div>

    <Dialog v-model:visible="showAssign" :header="t('tickets.assign')" :style="{ width: '400px' }" modal>
      <div class="form-field">
        <label>{{ t('tickets.assigneeId') }}</label>
        <InputText v-model="assigneeId" :placeholder="t('tickets.assigneeIdPlaceholder')" class="w-full" />
      </div>
      <template #footer>
        <Button :label="t('common.cancel')" text @click="showAssign = false" />
        <Button :label="t('tickets.assign')" icon="pi pi-check" :disabled="!assigneeId" @click="assignTicket" />
      </template>
    </Dialog>
  </div>
  <div v-else class="loading-state"><i class="pi pi-spin pi-spinner" style="font-size: 2rem" /></div>
</template>

<style scoped>
.ticket-layout { display: grid; grid-template-columns: 340px 1fr; gap: 1.5rem; }
.ticket-sidebar { display: flex; flex-direction: column; gap: 1rem; }
.info-grid { display: flex; flex-direction: column; gap: 1rem; }
.info-item { display: flex; flex-direction: column; gap: 0.25rem; }
.info-label { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-color-2); }
.order-link { color: var(--delivary-primary); text-decoration: none; font-weight: 600; }
.order-link:hover { text-decoration: underline; }
.description-text { font-size: 0.9rem; color: var(--text-color); line-height: 1.6; white-space: pre-line; }

.messages-card { height: 100%; display: flex; flex-direction: column; }
.messages-list { max-height: 500px; overflow-y: auto; display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1rem; padding-right: 0.5rem; }
.message { padding: 0.75rem 1rem; border-radius: 10px; background: var(--surface-ground); border: 1px solid var(--surface-border); }
.message.internal { background: #fffbeb; border-color: #fde68a; }
.message-header { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.35rem; flex-wrap: wrap; }
.message-sender { font-weight: 600; font-size: 0.85rem; color: var(--text-color); }
.role-tag { font-size: 0.65rem !important; }
.message-time { font-size: 0.75rem; color: var(--text-color-2); margin-inline-start: auto; }
.message-body { font-size: 0.9rem; color: var(--text-color); line-height: 1.5; white-space: pre-line; }
.no-messages { text-align: center; padding: 2rem; color: var(--text-color-2); }

.message-input { border-top: 1px solid var(--surface-border); padding-top: 1rem; }
.message-actions { display: flex; align-items: center; justify-content: space-between; margin-top: 0.5rem; }
.internal-toggle { display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; color: var(--text-color-2); }

.form-field { display: flex; flex-direction: column; gap: 0.35rem; }
.form-field label { font-size: 0.85rem; font-weight: 600; color: var(--text-color); }
.w-full { width: 100%; }
.loading-state { text-align: center; padding: 3rem; color: var(--text-color-2); }

@media (max-width: 991px) { .ticket-layout { grid-template-columns: 1fr; } }
</style>

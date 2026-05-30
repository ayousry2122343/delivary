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
  return `${amount.toFixed(2)} ${order.value?.currency ?? 'EGP'}`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

onMounted(() => store.fetchOrder(orderId));
</script>

<template>
  <div v-if="order">
    <PageHeader :title="`${t('orders.order')} #${order.orderNumber}`" :subtitle="formatDate(order.createdAt)">
      <template #actions>
        <Button v-for="tr in availableTransitions" :key="tr.status" :label="tr.label" :icon="tr.icon" severity="success" @click="advanceStatus(tr.status)" />
        <Button v-if="canCancel" :label="t('orders.cancel')" icon="pi pi-times" severity="danger" outlined @click="handleCancel" />
        <Button icon="pi pi-arrow-left" text rounded severity="secondary" @click="router.push('/orders')" />
      </template>
    </PageHeader>

    <div class="order-layout">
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
              <div class="summary-value num">{{ formatCurrency(order.total) }}</div>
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
          <template #title><span class="font-display">{{ t('orders.items') }}</span></template>
          <template #content>
            <DataTable :value="order.items" stripedRows>
              <Column field="nameEn" :header="t('orders.product')">
                <template #body="{ data }">
                  <div class="cell-primary">{{ data.nameEn }}</div>
                  <div v-if="data.nameAr" class="cell-secondary">{{ data.nameAr }}</div>
                </template>
              </Column>
              <Column field="quantity" :header="t('orders.qty')" style="width: 80px" />
              <Column field="unitPrice" :header="t('orders.unitPrice')">
                <template #body="{ data }"><span class="num">{{ formatCurrency(data.unitPrice) }}</span></template>
              </Column>
              <Column field="totalPrice" :header="t('orders.itemTotal')">
                <template #body="{ data }"><span class="num">{{ formatCurrency(data.totalPrice) }}</span></template>
              </Column>
            </DataTable>
            <div class="order-totals">
              <div class="total-row"><span>{{ t('orders.subtotal') }}</span><span class="num">{{ formatCurrency(order.subtotal) }}</span></div>
              <div class="total-row"><span>{{ t('orders.deliveryFee') }}</span><span class="num">{{ formatCurrency(order.deliveryFee) }}</span></div>
              <div v-if="order.discount > 0" class="total-row discount"><span>{{ t('orders.discount') }}</span><span class="num">-{{ formatCurrency(order.discount) }}</span></div>
              <div class="total-row grand-total"><span>{{ t('orders.grandTotal') }}</span><span class="num">{{ formatCurrency(order.total) }}</span></div>
            </div>
          </template>
        </Card>

        <!-- People -->
        <div class="people-row">
          <Card class="people-card">
            <template #title><span class="font-display">{{ t('orders.customer') }}</span></template>
            <template #content>
              <div class="person-name">{{ order.customer?.fullName || '—' }}</div>
              <div class="person-detail num">{{ order.customer?.phone }}</div>
            </template>
          </Card>
          <Card class="people-card">
            <template #title><span class="font-display">{{ t('orders.vendor') }}</span></template>
            <template #content>
              <div class="person-name">{{ order.vendor?.nameEn || '—' }}</div>
              <div class="person-detail">{{ order.vendor?.nameAr }}</div>
            </template>
          </Card>
          <Card class="people-card">
            <template #title><span class="font-display">{{ t('orders.driver') }}</span></template>
            <template #content>
              <div v-if="order.driver?.fullName" class="person-name">{{ order.driver.fullName }}</div>
              <div v-else class="person-detail">{{ t('orders.noDriver') }}</div>
            </template>
          </Card>
        </div>
      </div>

      <!-- Sidebar: Timeline -->
      <div class="order-sidebar">
        <Card>
          <template #title><span class="font-display">{{ t('orders.timeline') }}</span></template>
          <template #content>
            <Timeline :value="order.statusHistory" class="order-timeline">
              <template #content="{ item }">
                <div class="timeline-entry">
                  <StatusBadge :status="item.toStatus" />
                  <div class="timeline-date num">{{ formatDate(item.createdAt) }}</div>
                  <div v-if="item.note" class="timeline-note">{{ item.note }}</div>
                </div>
              </template>
            </Timeline>
          </template>
        </Card>
        <Card v-if="order.specialNotes">
          <template #title><span class="font-display">{{ t('orders.notes') }}</span></template>
          <template #content><p class="order-notes">{{ order.specialNotes }}</p></template>
        </Card>
      </div>
    </div>
  </div>

  <div v-else class="loading-state">
    <i class="pi pi-spin pi-spinner" style="font-size: 2rem" />
  </div>
</template>

<style scoped>
.order-layout { display: grid; grid-template-columns: 1fr 320px; gap: 1.5rem; align-items: start; }
@media (max-width: 991px) { .order-layout { grid-template-columns: 1fr; } }
.summary-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
.summary-card { text-align: center; }
.summary-card.express { border: 1px solid #f59e0b; }
.summary-label { font-size: 0.8rem; color: var(--text-color-2); margin-bottom: 0.5rem; font-weight: 500; }
.summary-value { font-size: 1.25rem; font-weight: 700; color: var(--text-color); }
.items-card { margin-bottom: 1.5rem; }
.order-totals { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--surface-border); max-width: 300px; margin-inline-start: auto; }
.total-row { display: flex; justify-content: space-between; padding: 0.35rem 0; font-size: 0.9rem; }
.total-row.discount { color: #16a34a; }
.total-row.grand-total { font-weight: 700; font-size: 1rem; border-top: 1px solid var(--surface-border); padding-top: 0.5rem; margin-top: 0.25rem; }
.people-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; }
@media (max-width: 768px) { .people-row { grid-template-columns: 1fr; } }
.cell-primary { font-weight: 500; color: var(--text-color); }
.cell-secondary { font-size: 0.8rem; color: var(--text-color-2); margin-top: 0.15rem; }
.person-name { font-weight: 600; color: var(--text-color); }
.person-detail { font-size: 0.85rem; color: var(--text-color-2); margin-top: 0.25rem; }
.order-timeline :deep(.p-timeline-event-content) { padding-bottom: 1.25rem; }
.timeline-entry { display: flex; flex-direction: column; gap: 0.25rem; }
.timeline-date { font-size: 0.75rem; color: var(--text-color-2); }
.timeline-note { font-size: 0.8rem; color: var(--text-color); font-style: italic; }
.order-notes { font-size: 0.9rem; color: var(--text-color); line-height: 1.5; }
.loading-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

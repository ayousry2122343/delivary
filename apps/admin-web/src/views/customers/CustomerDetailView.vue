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
import { useCustomersStore } from '@/stores/customers';
import { useAppToast } from '@/composables/useToast';
import type { UserStatus } from '@/api/customers.api';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const store = useCustomersStore();
const confirm = useConfirm();
const { success, error } = useAppToast();

const customerId = route.params.id as string;
const customer = computed(() => store.currentCustomer);

const canSuspend = computed(() => customer.value?.status === 'ACTIVE');
const canBan = computed(() => customer.value?.status === 'SUSPENDED');
const canReactivate = computed(() =>
  customer.value?.status === 'SUSPENDED' || customer.value?.status === 'BANNED'
);

async function changeStatus(status: UserStatus) {
  confirm.require({
    header: t('customers.confirmStatusChange'),
    message: t('customers.confirmStatusMsg', { status }),
    accept: async () => {
      try {
        await store.updateStatus(customerId, status);
        success(t('customers.statusUpdated'));
        await store.fetchCustomer(customerId);
      } catch {
        error(t('common.error'));
      }
    },
  });
}

function viewOrder(orderId: string) {
  router.push(`/orders/${orderId}`);
}

onMounted(() => store.fetchCustomer(customerId));
</script>

<template>
  <div v-if="customer">
    <PageHeader :title="customer.fullName || t('customers.customer')" :subtitle="customer.phone || customer.email || ''">
      <template #actions>
        <Button v-if="canSuspend" :label="t('customers.suspend')" icon="pi pi-ban" severity="danger" outlined @click="changeStatus('SUSPENDED')" />
        <Button v-if="canBan" :label="t('customers.ban')" icon="pi pi-times-circle" severity="danger" @click="changeStatus('BANNED')" />
        <Button v-if="canReactivate" :label="t('customers.reactivate')" icon="pi pi-replay" severity="success" outlined @click="changeStatus('ACTIVE')" />
        <Button icon="pi pi-arrow-left" text rounded severity="secondary" @click="router.push('/customers')" />
      </template>
    </PageHeader>

    <TabView>
      <TabPanel value="0" :header="t('customers.profile')">
        <div class="detail-grid">
          <Card>
            <template #content>
              <div class="detail-rows">
                <div class="detail-row">
                  <span class="detail-label">{{ t('customers.status') }}</span>
                  <StatusBadge :status="customer.status" />
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('customers.phone') }}</span>
                  <span class="num">{{ customer.phone || '—' }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('customers.email') }}</span>
                  <span>{{ customer.email || '—' }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('customers.totalOrders') }}</span>
                  <span class="num">{{ customer._count?.orders ?? 0 }}</span>
                </div>
                <div class="detail-row" v-if="customer.lastLoginAt">
                  <span class="detail-label">{{ t('customers.lastLogin') }}</span>
                  <span class="num">{{ new Date(customer.lastLoginAt).toLocaleDateString() }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('customers.joinedAt') }}</span>
                  <span class="num">{{ new Date(customer.createdAt).toLocaleDateString() }}</span>
                </div>
              </div>
            </template>
          </Card>
        </div>
      </TabPanel>

      <TabPanel value="1" :header="t('customers.addresses')">
        <div v-if="!customer.addresses?.length" class="empty-state">{{ t('customers.noAddresses') }}</div>
        <div v-else class="addresses-grid">
          <Card v-for="addr in customer.addresses" :key="addr.id" class="addr-card">
            <template #content>
              <div class="addr-header">
                <span class="addr-label">{{ addr.label }}</span>
                <Tag v-if="addr.isDefault" :value="t('customers.defaultAddr')" severity="info" />
              </div>
              <div class="addr-text">{{ addr.addressEn || addr.addressAr || '—' }}</div>
              <div v-if="addr.landmark" class="addr-landmark"><i class="pi pi-map-marker" /> {{ addr.landmark }}</div>
            </template>
          </Card>
        </div>
      </TabPanel>

      <TabPanel value="2" :header="t('customers.orderHistory')">
        <DataTable
          :value="customer.orders || []"
          stripedRows
          class="orders-table"
        >
          <Column field="orderNumber" :header="t('orders.orderNumber')" style="min-width: 120px">
            <template #body="{ data }">
              <Button :label="`#${data.orderNumber}`" text size="small" @click="viewOrder(data.id)" />
            </template>
          </Column>
          <Column field="vendor.nameEn" :header="t('orders.vendor')" style="min-width: 150px" />
          <Column field="status" :header="t('orders.status')" style="min-width: 130px">
            <template #body="{ data }">
              <StatusBadge :status="data.status" />
            </template>
          </Column>
          <Column field="totalAmount" :header="t('orders.total')" style="min-width: 100px">
            <template #body="{ data }"><span class="num">{{ Number(data.total).toFixed(2) }}</span></template>
          </Column>
          <Column field="createdAt" :header="t('orders.date')" style="min-width: 120px">
            <template #body="{ data }"><span class="num">{{ new Date(data.createdAt).toLocaleDateString() }}</span></template>
          </Column>
          <template #empty>
            <div class="empty-state">{{ t('customers.noOrders') }}</div>
          </template>
        </DataTable>
      </TabPanel>

      <TabPanel value="3" :header="t('customers.favorites')">
        <div v-if="!customer.favorites?.length" class="empty-state">{{ t('customers.noFavorites') }}</div>
        <div v-else class="favorites-grid">
          <template v-for="fav in customer.favorites" :key="fav.id">
            <Card v-if="fav.vendor" class="fav-card">
              <template #content>
                <div class="fav-vendor">
                  <img v-if="fav.vendor.logoUrl" :src="fav.vendor.logoUrl" class="fav-logo" :alt="fav.vendor.nameEn" />
                  <div v-else class="fav-logo-placeholder">{{ fav.vendor.nameEn.charAt(0) }}</div>
                  <div>
                    <div class="fav-name font-display">{{ fav.vendor.nameEn }}</div>
                    <div class="fav-name-ar">{{ fav.vendor.nameAr }}</div>
                  </div>
                </div>
              </template>
            </Card>
          </template>
        </div>
      </TabPanel>
    </TabView>
  </div>

  <div v-else class="loading-state">
    <i class="pi pi-spin pi-spinner" style="font-size: 2rem" />
  </div>
</template>

<style scoped>
.detail-grid { max-width: 700px; }
.detail-rows { display: flex; flex-direction: column; gap: 0.75rem; }
.detail-row { display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 0; border-bottom: 1px solid var(--surface-border); }
.detail-row:last-child { border-bottom: none; }
.detail-label { font-size: 0.85rem; color: var(--text-color-2); font-weight: 500; }
.addresses-grid, .favorites-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem; }
.addr-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.35rem; }
.addr-label { font-weight: 600; font-size: 0.95rem; }
.addr-text { font-size: 0.85rem; color: var(--text-color); }
.addr-landmark { font-size: 0.8rem; color: var(--text-color-2); margin-top: 0.25rem; display: flex; align-items: center; gap: 0.35rem; }
.orders-table { border-radius: 12px; overflow: hidden; }
.fav-vendor { display: flex; align-items: center; gap: 0.75rem; }
.fav-logo { width: 40px; height: 40px; border-radius: 10px; object-fit: cover; }
.fav-logo-placeholder { width: 40px; height: 40px; border-radius: 10px; background: linear-gradient(135deg, #FF5E1F 0%, #F04205 100%); color: white; display: flex; align-items: center; justify-content: center; font-weight: 700; }
.fav-name { font-weight: 600; color: var(--text-color); }
.fav-name-ar { font-size: 0.8rem; color: var(--text-color-2); }
.empty-state, .loading-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

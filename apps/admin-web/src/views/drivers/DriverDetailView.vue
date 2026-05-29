<script setup lang="ts">
import { onMounted, ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import TabView from 'primevue/tabview';
import TabPanel from 'primevue/tabpanel';
import Dialog from 'primevue/dialog';
import Textarea from 'primevue/textarea';
import { useConfirm } from 'primevue/useconfirm';
import PageHeader from '@/components/PageHeader.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useDriversStore } from '@/stores/drivers';
import { useAppToast } from '@/composables/useToast';
import type { DriverStatus } from '@/api/drivers.api';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const store = useDriversStore();
const confirm = useConfirm();
const { success, error } = useAppToast();

const driverId = route.params.id as string;
const driver = computed(() => store.currentDriver);

const showReviewDialog = ref(false);
const reviewDocId = ref('');
const reviewNote = ref('');
const reviewAction = ref<'APPROVED' | 'REJECTED'>('APPROVED');
const reviewing = ref(false);

const canApprove = computed(() => driver.value?.status === 'DOCUMENTS_SUBMITTED');
const canSuspend = computed(() => driver.value?.status === 'APPROVED');
const canBan = computed(() => driver.value?.status === 'SUSPENDED');
const canReactivate = computed(() =>
  driver.value?.status === 'SUSPENDED' || driver.value?.status === 'BANNED'
);

const availabilitySeverity: Record<string, string> = {
  ONLINE: 'success',
  OFFLINE: 'secondary',
  BUSY: 'warn',
};

const docStatusSeverity: Record<string, string> = {
  PENDING: 'warn',
  APPROVED: 'success',
  REJECTED: 'danger',
};

async function changeStatus(status: DriverStatus) {
  confirm.require({
    header: t('drivers.confirmStatusChange'),
    message: t('drivers.confirmStatusMsg', { status }),
    accept: async () => {
      try {
        await store.updateDriver(driverId, { status });
        success(t('drivers.statusUpdated'));
      } catch {
        error(t('common.error'));
      }
    },
  });
}

function openReview(docId: string, action: 'APPROVED' | 'REJECTED') {
  reviewDocId.value = docId;
  reviewAction.value = action;
  reviewNote.value = '';
  showReviewDialog.value = true;
}

async function submitReview() {
  reviewing.value = true;
  try {
    await store.reviewDocument(driverId, reviewDocId.value, {
      status: reviewAction.value,
      reviewNote: reviewNote.value || undefined,
    });
    success(t('drivers.docReviewed'));
    showReviewDialog.value = false;
    await store.fetchDriver(driverId);
  } catch {
    error(t('common.error'));
  } finally {
    reviewing.value = false;
  }
}

onMounted(() => store.fetchDriver(driverId));
</script>

<template>
  <div v-if="driver">
    <PageHeader :title="driver.user?.fullName || t('drivers.driver')" :subtitle="driver.user?.phone || driver.user?.email || ''">
      <template #actions>
        <Button v-if="canApprove" :label="t('drivers.approve')" icon="pi pi-check" severity="success" @click="changeStatus('APPROVED')" />
        <Button v-if="canSuspend" :label="t('drivers.suspend')" icon="pi pi-ban" severity="danger" outlined @click="changeStatus('SUSPENDED')" />
        <Button v-if="canBan" :label="t('drivers.ban')" icon="pi pi-times-circle" severity="danger" @click="changeStatus('BANNED')" />
        <Button v-if="canReactivate" :label="t('drivers.reactivate')" icon="pi pi-replay" severity="success" outlined @click="changeStatus('APPROVED')" />
        <Button icon="pi pi-arrow-left" text rounded severity="secondary" @click="router.push('/drivers')" />
      </template>
    </PageHeader>

    <!-- Onboarding Banner -->
    <div v-if="driver.status === 'PENDING_ONBOARDING'" class="status-banner info">
      <i class="pi pi-info-circle" />
      <span>{{ t('drivers.onboardingPending') }}</span>
    </div>
    <div v-if="driver.status === 'DOCUMENTS_SUBMITTED'" class="status-banner warn">
      <i class="pi pi-exclamation-triangle" />
      <span>{{ t('drivers.docsSubmitted') }}</span>
    </div>

    <TabView>
      <TabPanel value="0" :header="t('drivers.profile')">
        <div class="detail-grid">
          <Card>
            <template #content>
              <div class="detail-rows">
                <div class="detail-row">
                  <span class="detail-label">{{ t('drivers.status') }}</span>
                  <StatusBadge :status="driver.status" />
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('drivers.availabilityLabel') }}</span>
                  <Tag :value="t(`drivers.availability.${driver.availability}`)" :severity="availabilitySeverity[driver.availability] || 'secondary'" />
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('drivers.deliveries') }}</span>
                  <span class="num">{{ driver.totalDeliveries }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('drivers.rating') }}</span>
                  <span v-if="driver.averageRating" class="num">{{ Number(driver.averageRating).toFixed(1) }} ★ ({{ driver.totalRatings }})</span>
                  <span v-else class="text-muted">{{ t('drivers.noRating') }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('drivers.acceptanceRate') }}</span>
                  <span v-if="driver.acceptanceRate" class="num">{{ Number(driver.acceptanceRate).toFixed(0) }}%</span>
                  <span v-else class="text-muted">—</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('drivers.completionRate') }}</span>
                  <span v-if="driver.completionRate" class="num">{{ Number(driver.completionRate).toFixed(0) }}%</span>
                  <span v-else class="text-muted">—</span>
                </div>
                <div class="detail-row" v-if="driver.onboardedAt">
                  <span class="detail-label">{{ t('drivers.onboardedAt') }}</span>
                  <span class="num">{{ new Date(driver.onboardedAt).toLocaleDateString() }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('drivers.joinedAt') }}</span>
                  <span class="num">{{ new Date(driver.createdAt).toLocaleDateString() }}</span>
                </div>
              </div>
            </template>
          </Card>
        </div>
      </TabPanel>

      <TabPanel value="1" :header="t('drivers.documents')">
        <div v-if="!driver.documents?.length" class="empty-state">{{ t('drivers.noDocs') }}</div>
        <div v-else class="docs-grid">
          <Card v-for="doc in driver.documents" :key="doc.id" class="doc-card">
            <template #content>
              <div class="doc-header">
                <span class="doc-type font-display">{{ t(`drivers.docTypes.${doc.type}`) }}</span>
                <Tag :value="doc.status" :severity="docStatusSeverity[doc.status] || 'secondary'" />
              </div>
              <div class="doc-meta">
                <span v-if="doc.expiresAt" class="doc-expires num">{{ t('drivers.expires') }}: {{ new Date(doc.expiresAt).toLocaleDateString() }}</span>
                <span class="doc-date num">{{ new Date(doc.createdAt).toLocaleDateString() }}</span>
              </div>
              <div v-if="doc.reviewNote" class="doc-note">{{ doc.reviewNote }}</div>
              <div v-if="doc.status === 'PENDING'" class="doc-actions">
                <Button :label="t('drivers.approveDoc')" icon="pi pi-check" size="small" severity="success" @click="openReview(doc.id, 'APPROVED')" />
                <Button :label="t('drivers.rejectDoc')" icon="pi pi-times" size="small" severity="danger" outlined @click="openReview(doc.id, 'REJECTED')" />
              </div>
            </template>
          </Card>
        </div>
      </TabPanel>

      <TabPanel value="2" :header="t('drivers.vehicles')">
        <div v-if="!driver.vehicles?.length" class="empty-state">{{ t('drivers.noVehicles') }}</div>
        <div v-else class="vehicles-grid">
          <Card v-for="v in driver.vehicles" :key="v.id" class="vehicle-card">
            <template #content>
              <div class="vehicle-header">
                <span class="vehicle-type font-display">
                  <i :class="vehicleIcon(v.type)" />
                  {{ t(`drivers.vehicleTypes.${v.type}`) }}
                </span>
                <Tag :value="v.isActive ? t('common.yes') : t('common.no')" :severity="v.isActive ? 'success' : 'secondary'" />
              </div>
              <div class="vehicle-plate num">{{ v.plateNumber }}</div>
              <div class="vehicle-info" v-if="v.brand || v.model">
                {{ [v.brand, v.model, v.year].filter(Boolean).join(' ') }}
              </div>
              <div class="vehicle-color" v-if="v.color">{{ v.color }}</div>
            </template>
          </Card>
        </div>
      </TabPanel>
    </TabView>

    <!-- Review Dialog -->
    <Dialog v-model:visible="showReviewDialog" :header="reviewAction === 'APPROVED' ? t('drivers.approveDoc') : t('drivers.rejectDoc')" :style="{ width: '450px' }" modal>
      <div class="form-field">
        <label>{{ t('drivers.reviewNote') }}</label>
        <Textarea v-model="reviewNote" rows="3" class="w-full" :placeholder="t('drivers.reviewNotePlaceholder')" />
      </div>
      <template #footer>
        <Button :label="t('common.cancel')" text @click="showReviewDialog = false" />
        <Button
          :label="reviewAction === 'APPROVED' ? t('drivers.approveDoc') : t('drivers.rejectDoc')"
          :icon="reviewAction === 'APPROVED' ? 'pi pi-check' : 'pi pi-times'"
          :severity="reviewAction === 'APPROVED' ? 'success' : 'danger'"
          :loading="reviewing"
          @click="submitReview"
        />
      </template>
    </Dialog>
  </div>

  <div v-else class="loading-state">
    <i class="pi pi-spin pi-spinner" style="font-size: 2rem" />
  </div>
</template>

<script lang="ts">
function vehicleIcon(type: string): string {
  const map: Record<string, string> = {
    BICYCLE: 'pi pi-directions',
    MOTORCYCLE: 'pi pi-car',
    CAR: 'pi pi-car',
    VAN: 'pi pi-truck',
  };
  return map[type] || 'pi pi-car';
}
</script>

<style scoped>
.status-banner { border-radius: 10px; padding: 0.75rem 1.25rem; display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1.5rem; font-weight: 500; }
.status-banner.info { background: #dbeafe; border: 1px solid #3b82f6; color: #1e40af; }
.status-banner.warn { background: #fef3c7; border: 1px solid #f59e0b; color: #92400e; }
.detail-grid { max-width: 700px; }
.detail-rows { display: flex; flex-direction: column; gap: 0.75rem; }
.detail-row { display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 0; border-bottom: 1px solid var(--surface-border); }
.detail-row:last-child { border-bottom: none; }
.detail-label { font-size: 0.85rem; color: var(--text-color-2); font-weight: 500; }
.text-muted { color: var(--text-color-2); }
.docs-grid, .vehicles-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1rem; }
.doc-header, .vehicle-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.5rem; }
.doc-type, .vehicle-type { font-weight: 600; display: flex; align-items: center; gap: 0.5rem; }
.doc-meta { font-size: 0.8rem; color: var(--text-color-2); display: flex; gap: 1rem; margin-bottom: 0.35rem; }
.doc-note { font-size: 0.85rem; color: var(--text-color); background: var(--surface-ground); border-radius: 8px; padding: 0.5rem 0.75rem; margin-top: 0.5rem; }
.doc-actions { display: flex; gap: 0.5rem; margin-top: 0.75rem; }
.vehicle-plate { font-size: 1.1rem; font-weight: 700; color: var(--text-color); letter-spacing: 0.05em; }
.vehicle-info { font-size: 0.85rem; color: var(--text-color-2); margin-top: 0.25rem; }
.vehicle-color { font-size: 0.8rem; color: var(--text-color-2); }
.form-field { display: flex; flex-direction: column; gap: 0.35rem; }
.form-field label { font-size: 0.85rem; font-weight: 600; color: var(--text-color); }
.w-full { width: 100%; }
.empty-state, .loading-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

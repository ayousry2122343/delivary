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
import TabView from 'primevue/tabview';
import TabPanel from 'primevue/tabpanel';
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
    <PageHeader :title="vendor.nameEn" :subtitle="vendor.nameAr">
      <template #actions>
        <Button v-if="canApprove" :label="t('vendors.approve')" icon="pi pi-check" severity="success" @click="changeStatus('ACTIVE')" />
        <Button v-if="canSuspend" :label="t('vendors.suspend')" icon="pi pi-ban" severity="danger" outlined @click="changeStatus('SUSPENDED')" />
        <Button v-if="canActivate && vendor.status === 'SUSPENDED'" :label="t('vendors.reactivate')" icon="pi pi-replay" severity="success" outlined @click="changeStatus('ACTIVE')" />
        <Button v-if="!editing" :label="t('common.edit')" icon="pi pi-pencil" severity="secondary" @click="startEdit" />
        <Button icon="pi pi-arrow-left" text rounded severity="secondary" @click="router.push('/vendors')" />
      </template>
    </PageHeader>

    <!-- KYC Banner -->
    <div v-if="vendor.status === 'PENDING_KYC'" class="kyc-banner">
      <i class="pi pi-exclamation-triangle" />
      <span>{{ t('vendors.kycPending') }}</span>
    </div>

    <TabView>
      <TabPanel value="0" :header="t('vendors.details')">
        <div v-if="!editing" class="detail-grid">
          <Card>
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
                  <span class="num">{{ vendor.commissionPct }}%</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.rating') }}</span>
                  <span v-if="vendor.avgRating" class="num">{{ vendor.avgRating.toFixed(1) }} <i class="pi pi-star-fill" /></span>
                  <span v-else class="text-muted">{{ t('vendors.noRating') }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.totalRatings') }}</span>
                  <span class="num">{{ vendor.totalRatings }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">{{ t('vendors.contactPhone') }}</span>
                  <span class="num">{{ vendor.contactPhone || '—' }}</span>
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
        <div v-else>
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

      <TabPanel value="1" :header="t('vendors.branches')">
        <div v-if="store.branches.length === 0" class="empty-state">{{ t('vendors.noBranches') }}</div>
        <div v-else class="branches-grid">
          <Card v-for="branch in store.branches" :key="branch.id" class="branch-card">
            <template #content>
              <div class="branch-header">
                <span class="branch-name font-display">{{ branch.nameEn }}</span>
                <Tag v-if="branch.isDefault" :value="t('vendors.mainBranch')" severity="info" />
              </div>
              <div class="branch-address">{{ branch.addressEn || branch.addressAr || '—' }}</div>
              <div v-if="branch.phone" class="branch-phone num"><i class="pi pi-phone" /> {{ branch.phone }}</div>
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
.kyc-banner { background: #fef3c7; border: 1px solid #f59e0b; border-radius: 10px; padding: 0.75rem 1.25rem; display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1.5rem; color: #92400e; font-weight: 500; }
.detail-grid { max-width: 700px; }
.detail-rows { display: flex; flex-direction: column; gap: 0.75rem; }
.detail-row { display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 0; border-bottom: 1px solid var(--surface-border); }
.detail-row:last-child { border-bottom: none; }
.detail-label { font-size: 0.85rem; color: var(--text-color-2); font-weight: 500; }
.text-muted { color: var(--text-color-2); }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.form-field { display: flex; flex-direction: column; gap: 0.35rem; }
.form-field label { font-size: 0.85rem; font-weight: 600; color: var(--text-color); }
.form-field.full-width { grid-column: 1 / -1; }
.w-full { width: 100%; }
.form-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 1.5rem; padding-top: 1rem; border-top: 1px solid var(--surface-border); }
.branches-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1rem; }
.branch-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.5rem; }
.branch-name { font-weight: 600; }
.branch-address { font-size: 0.85rem; color: var(--text-color-2); margin-bottom: 0.35rem; }
.branch-phone { font-size: 0.85rem; color: var(--text-color); }
.empty-state, .loading-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
</style>

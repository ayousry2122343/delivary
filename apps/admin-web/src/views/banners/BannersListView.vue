<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import { useConfirm } from 'primevue/useconfirm';
import PageHeader from '@/components/PageHeader.vue';
import { useBannersStore } from '@/stores/banners';
import { useAppToast } from '@/composables/useToast';
import type { CreateBannerPayload } from '@/api/banners.api';

const { t } = useI18n();
const store = useBannersStore();
const confirm = useConfirm();
const { success, error } = useAppToast();

const showCreate = ref(false);
const creating = ref(false);
const newBanner = ref<CreateBannerPayload>({ titleEn: '', titleAr: '', imageUrl: '' });

async function loadBanners() {
  await store.fetchBanners({ limit: 50 });
}

async function createBanner() {
  creating.value = true;
  try {
    await store.createBanner(newBanner.value);
    success(t('banners.created'));
    showCreate.value = false;
    newBanner.value = { titleEn: '', titleAr: '', imageUrl: '' };
    loadBanners();
  } catch { error(t('common.error')); } finally { creating.value = false; }
}

async function toggleStatus(id: string, currentStatus: string) {
  const next = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
  try {
    await store.updateBanner(id, { status: next as any });
    success(t('banners.statusUpdated'));
    loadBanners();
  } catch { error(t('common.error')); }
}

async function deleteBanner(id: string) {
  confirm.require({
    header: t('banners.confirmDelete'),
    message: t('banners.confirmDeleteMsg'),
    accept: async () => {
      try {
        await store.deleteBanner(id);
        success(t('banners.deleted'));
      } catch { error(t('common.error')); }
    },
  });
}

onMounted(loadBanners);
</script>

<template>
  <div>
    <PageHeader :title="t('banners.title')" :subtitle="t('banners.subtitle')">
      <template #actions>
        <Button :label="t('banners.create')" icon="pi pi-plus" @click="showCreate = true" />
      </template>
    </PageHeader>

    <div v-if="store.loading" class="loading-state"><i class="pi pi-spin pi-spinner" style="font-size: 2rem" /></div>

    <div v-else-if="!store.banners.length" class="empty-state">{{ t('banners.noResults') }}</div>

    <div v-else class="banners-grid">
      <Card v-for="banner in store.banners" :key="banner.id" class="banner-card">
        <template #content>
          <div class="banner-image-wrapper">
            <img :src="banner.imageUrl" :alt="banner.titleEn" class="banner-image" />
            <Tag :value="banner.status" :severity="banner.status === 'ACTIVE' ? 'success' : 'secondary'" class="banner-status-tag" />
          </div>
          <div class="banner-info">
            <div class="banner-title font-display">{{ banner.titleEn }}</div>
            <div class="banner-title-ar">{{ banner.titleAr }}</div>
            <div class="banner-meta">
              <span>{{ t('banners.position') }}: <span class="num">{{ banner.position }}</span></span>
              <span v-if="banner.endsAt">{{ t('banners.endsAt') }}: <span class="num">{{ new Date(banner.endsAt).toLocaleDateString() }}</span></span>
            </div>
          </div>
          <div class="banner-actions">
            <Button :icon="banner.status === 'ACTIVE' ? 'pi pi-eye-slash' : 'pi pi-eye'" text rounded size="small" :severity="banner.status === 'ACTIVE' ? 'warn' : 'success'" @click="toggleStatus(banner.id, banner.status)" />
            <Button icon="pi pi-trash" text rounded size="small" severity="danger" @click="deleteBanner(banner.id)" />
          </div>
        </template>
      </Card>
    </div>

    <Dialog v-model:visible="showCreate" :header="t('banners.create')" :style="{ width: '500px' }" modal>
      <div class="form-grid">
        <div class="form-field"><label>{{ t('banners.titleEn') }}</label><InputText v-model="newBanner.titleEn" class="w-full" /></div>
        <div class="form-field"><label>{{ t('banners.titleAr') }}</label><InputText v-model="newBanner.titleAr" dir="rtl" class="w-full" /></div>
        <div class="form-field full-width"><label>{{ t('banners.imageUrl') }}</label><InputText v-model="newBanner.imageUrl" class="w-full" placeholder="https://..." /></div>
        <div class="form-field full-width"><label>{{ t('banners.linkUrl') }}</label><InputText v-model="newBanner.linkUrl" class="w-full" placeholder="https://..." /></div>
      </div>
      <template #footer>
        <Button :label="t('common.cancel')" text @click="showCreate = false" />
        <Button :label="t('banners.create')" icon="pi pi-check" :loading="creating" :disabled="!newBanner.titleEn || !newBanner.imageUrl" @click="createBanner" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.banners-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 1.25rem; }
.banner-card { overflow: hidden; }
.banner-image-wrapper { position: relative; }
.banner-image { width: 100%; height: 160px; object-fit: cover; border-radius: 8px; }
.banner-status-tag { position: absolute; top: 8px; right: 8px; }
.banner-info { margin-top: 0.75rem; }
.banner-title { font-weight: 600; color: var(--text-color); }
.banner-title-ar { font-size: 0.85rem; color: var(--text-color-2); }
.banner-meta { display: flex; gap: 1rem; font-size: 0.8rem; color: var(--text-color-2); margin-top: 0.35rem; }
.banner-actions { display: flex; gap: 0.25rem; margin-top: 0.5rem; }
.empty-state, .loading-state { text-align: center; padding: 3rem; color: var(--text-color-2); }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.form-field { display: flex; flex-direction: column; gap: 0.35rem; }
.form-field label { font-size: 0.85rem; font-weight: 600; color: var(--text-color); }
.form-field.full-width { grid-column: 1 / -1; }
.w-full { width: 100%; }
</style>

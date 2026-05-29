<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from 'primevue/usetoast';
import Card from 'primevue/card';
import InputText from 'primevue/inputtext';
import ColorPicker from 'primevue/colorpicker';
import Select from 'primevue/select';
import Button from 'primevue/button';
import { useTenantStore } from '@/stores/tenant';

const { t } = useI18n();
const toast = useToast();
const tenantStore = useTenantStore();

const form = ref({
  name: '',
  primaryColor: 'FF5E1F',
  accentColor: '1E5A8C',
  logoUrl: '',
  defaultLanguage: 'ar',
  defaultCountry: 'EG',
});

const languageOptions = [
  { label: 'العربية', value: 'ar' },
  { label: 'English', value: 'en' },
];

const countryOptions = [
  { label: 'مصر / Egypt', value: 'EG' },
  { label: 'السعودية / Saudi Arabia', value: 'SA' },
  { label: 'الإمارات / UAE', value: 'AE' },
];

const saving = ref(false);

watch(() => tenantStore.currentTenant, (tenant) => {
  if (tenant) {
    form.value.name = tenant.tenant.name;
    const branding = tenant.tenant.brandingJson as Record<string, string>;
    const config = tenant.tenant.configJson as Record<string, string>;
    form.value.primaryColor = (branding.primary_color || '#FF5E1F').replace('#', '');
    form.value.accentColor = (branding.accent_color || '#1E5A8C').replace('#', '');
    form.value.logoUrl = branding.logo_url || '';
    form.value.defaultLanguage = config.default_language || 'ar';
    form.value.defaultCountry = config.default_country || 'EG';
  }
}, { immediate: true });

async function handleSave() {
  saving.value = true;
  try {
    await tenantStore.updateMyTenant({
      name: form.value.name,
      brandingJson: {
        primary_color: `#${form.value.primaryColor}`,
        accent_color: `#${form.value.accentColor}`,
        logo_url: form.value.logoUrl || null,
      },
      configJson: {
        default_language: form.value.defaultLanguage,
        default_country: form.value.defaultCountry,
      },
    } as never);
    toast.add({ severity: 'success', summary: t('tenantConfig.saved'), life: 3000 });
  } catch {
    toast.add({ severity: 'error', summary: t('common.error'), life: 3000 });
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  tenantStore.fetchMyTenant();
});
</script>

<template>
  <div class="config-page">
    <h1 class="page-title font-display">{{ t('tenantConfig.title') }}</h1>

    <div class="config-grid">
      <!-- General Settings -->
      <Card>
        <template #title>{{ t('tenantConfig.general') }}</template>
        <template #content>
          <div class="form-fields">
            <div class="field">
              <label>{{ t('tenants.name') }}</label>
              <InputText v-model="form.name" class="w-full" />
            </div>
            <div class="field">
              <label>{{ t('tenantConfig.defaultLanguage') }}</label>
              <Select
                v-model="form.defaultLanguage"
                :options="languageOptions"
                optionLabel="label"
                optionValue="value"
                class="w-full"
              />
            </div>
            <div class="field">
              <label>{{ t('tenantConfig.defaultCountry') }}</label>
              <Select
                v-model="form.defaultCountry"
                :options="countryOptions"
                optionLabel="label"
                optionValue="value"
                class="w-full"
              />
            </div>
          </div>
        </template>
      </Card>

      <!-- Branding -->
      <Card>
        <template #title>{{ t('tenantConfig.branding') }}</template>
        <template #content>
          <div class="form-fields">
            <div class="field">
              <label>{{ t('tenantConfig.primaryColor') }}</label>
              <div class="color-field">
                <ColorPicker v-model="form.primaryColor" />
                <InputText v-model="form.primaryColor" dir="ltr" style="width: 120px" />
              </div>
            </div>
            <div class="field">
              <label>{{ t('tenantConfig.accentColor') }}</label>
              <div class="color-field">
                <ColorPicker v-model="form.accentColor" />
                <InputText v-model="form.accentColor" dir="ltr" style="width: 120px" />
              </div>
            </div>
            <div class="field">
              <label>{{ t('tenantConfig.logoUrl') }}</label>
              <InputText v-model="form.logoUrl" dir="ltr" class="w-full" placeholder="https://" />
            </div>
          </div>
        </template>
      </Card>
    </div>

    <div class="save-bar">
      <Button
        :label="t('common.save')"
        icon="pi pi-save"
        :loading="saving"
        @click="handleSave"
      />
    </div>
  </div>
</template>

<style scoped>
.page-title {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
  margin-bottom: 1.5rem;
}

.config-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
  gap: 1.5rem;
}

.form-fields {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.field label {
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--text-color-2);
}

.w-full {
  width: 100%;
}

.color-field {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.save-bar {
  margin-top: 2rem;
  display: flex;
  justify-content: flex-end;
}
</style>

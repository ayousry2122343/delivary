<script setup lang="ts">
import { onMounted, ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import { useAuthStore } from '@/stores/auth';
import { useTenantStore } from '@/stores/tenant';
import { geographyApi, type Country } from '@/api/geography.api';

const { t } = useI18n();
const auth = useAuthStore();
const tenantStore = useTenantStore();

const countries = ref<Country[]>([]);
const healthStatus = ref<'ok' | 'error' | 'loading'>('loading');

const stats = computed(() => [
  {
    label: t('dashboard.totalCountries'),
    value: countries.value.length,
    icon: 'pi pi-globe',
    bg: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    shadow: 'rgba(16, 185, 129, 0.3)',
  },
  {
    label: t('dashboard.totalZones'),
    value: tenantStore.currentTenant?.usage?.orders ?? 0,
    icon: 'pi pi-map',
    bg: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
    shadow: 'rgba(59, 130, 246, 0.3)',
  },
  {
    label: t('dashboard.totalTenants'),
    value: auth.isSuperAdmin ? tenantStore.tenantsList.length : 1,
    icon: 'pi pi-building',
    bg: 'linear-gradient(135deg, #FF5E1F 0%, #F04205 100%)',
    shadow: 'rgba(255, 94, 31, 0.3)',
  },
  {
    label: t('dashboard.activeTenants'),
    value: auth.isSuperAdmin
      ? tenantStore.tenantsList.filter(t => t.status === 'ACTIVE' || t.status === 'TRIAL').length
      : 1,
    icon: 'pi pi-check-circle',
    bg: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
    shadow: 'rgba(139, 92, 246, 0.3)',
  },
]);

onMounted(async () => {
  try {
    const [countriesRes] = await Promise.all([
      geographyApi.getCountries(),
      tenantStore.fetchMyTenant(),
      auth.isSuperAdmin ? tenantStore.fetchAllTenants() : Promise.resolve(),
    ]);
    countries.value = countriesRes.data.data;
  } catch {
    // ignore
  }

  try {
    const res = await fetch('/api/v1/health');
    const data = await res.json();
    healthStatus.value = data.status === 'ok' ? 'ok' : 'error';
  } catch {
    healthStatus.value = 'error';
  }
});
</script>

<template>
  <div class="dashboard">
    <!-- Page Header -->
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t('dashboard.title') }}</h1>
        <p class="page-subtitle">
          {{ t('dashboard.welcome', { name: auth.userDisplayName || t('app.admin') }) }}
        </p>
      </div>
    </div>

    <!-- Stats Grid -->
    <div class="stats-grid">
      <div v-for="stat in stats" :key="stat.label" class="stat-card">
        <div class="stat-icon-wrap" :style="{ background: stat.bg, boxShadow: `0 8px 24px ${stat.shadow}` }">
          <i :class="stat.icon" />
        </div>
        <div class="stat-body">
          <span class="stat-value">{{ stat.value }}</span>
          <span class="stat-label">{{ stat.label }}</span>
        </div>
      </div>
    </div>

    <!-- Info Cards Row -->
    <div class="info-grid">
      <!-- System Health -->
      <Card class="info-card">
        <template #title>
          <div class="card-title-row">
            <i class="pi pi-server card-title-icon" />
            <span>{{ t('dashboard.systemHealth') }}</span>
          </div>
        </template>
        <template #content>
          <div class="health-indicator">
            <div class="health-dot" :class="healthStatus" />
            <span v-if="healthStatus === 'ok'" class="health-text success">
              {{ t('dashboard.healthy') }}
            </span>
            <span v-else-if="healthStatus === 'error'" class="health-text danger">
              {{ t('dashboard.unhealthy') }}
            </span>
            <span v-else class="health-text loading">
              {{ t('app.loading') }}
            </span>
          </div>

          <div class="health-services">
            <div class="health-service">
              <i class="pi pi-database" />
              <span>PostgreSQL</span>
              <Tag value="UP" severity="success" />
            </div>
            <div class="health-service">
              <i class="pi pi-bolt" />
              <span>Redis</span>
              <Tag value="UP" severity="success" />
            </div>
          </div>
        </template>
      </Card>

      <!-- Tenant Info -->
      <Card v-if="tenantStore.currentTenant" class="info-card">
        <template #title>
          <div class="card-title-row">
            <i class="pi pi-building card-title-icon" />
            <span>{{ tenantStore.currentTenant.tenant.name }}</span>
          </div>
        </template>
        <template #content>
          <div class="tenant-details">
            <div class="tenant-detail-row">
              <span class="detail-label">{{ t('tenants.status') }}</span>
              <Tag
                :value="t(`tenants.statuses.${tenantStore.currentTenant.tenant.status}`)"
                :severity="
                  tenantStore.currentTenant.tenant.status === 'ACTIVE' ? 'success' :
                  tenantStore.currentTenant.tenant.status === 'TRIAL' ? 'info' : 'warn'
                "
              />
            </div>
            <div class="tenant-detail-row">
              <span class="detail-label">{{ t('tenants.plan') }}</span>
              <Tag
                :value="t(`tenants.plans.${tenantStore.currentTenant.tenant.planTier}`)"
                severity="secondary"
              />
            </div>
            <div class="tenant-detail-row">
              <span class="detail-label">{{ t('tenants.slug') }}</span>
              <code class="detail-code">{{ tenantStore.currentTenant.tenant.slug }}</code>
            </div>
          </div>
        </template>
      </Card>
    </div>
  </div>
</template>

<style scoped>
.dashboard {
  max-width: 1200px;
}

.page-header {
  margin-bottom: 2rem;
}

.page-title {
  font-size: 1.75rem;
  font-weight: 800;
  color: #0f172a;
  letter-spacing: -0.025em;
}

.page-subtitle {
  color: #64748b;
  font-size: 0.95rem;
  margin-top: 0.25rem;
}

/* Stats */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1.25rem;
  margin-bottom: 1.75rem;
}

.stat-card {
  background: white;
  border: 1px solid var(--surface-border);
  border-radius: 14px;
  padding: 1.5rem;
  display: flex;
  align-items: center;
  gap: 1.25rem;
  transition: all 0.2s ease;
}

.stat-card:hover {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.06);
  transform: translateY(-2px);
}

.stat-icon-wrap {
  width: 52px;
  height: 52px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-size: 1.25rem;
  flex-shrink: 0;
}

.stat-body {
  display: flex;
  flex-direction: column;
}

.stat-value {
  font-size: 2rem;
  font-weight: 800;
  color: #0f172a;
  line-height: 1;
  letter-spacing: -0.03em;
}

.stat-label {
  font-size: 0.8rem;
  color: #64748b;
  font-weight: 500;
  margin-top: 0.35rem;
}

/* Info Cards */
.info-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
  gap: 1.25rem;
}

.card-title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1rem;
}

.card-title-icon {
  color: var(--delivary-primary);
}

/* Health */
.health-indicator {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 1.25rem;
}

.health-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.health-dot.ok {
  background: #22c55e;
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.4);
}

.health-dot.error {
  background: #ef4444;
  box-shadow: 0 0 8px rgba(239, 68, 68, 0.4);
}

.health-dot.loading {
  background: #f59e0b;
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

.health-text {
  font-weight: 600;
  font-size: 0.9rem;
}

.health-text.success { color: #22c55e; }
.health-text.danger { color: #ef4444; }
.health-text.loading { color: #f59e0b; }

.health-services {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.health-service {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: var(--surface-ground);
  border-radius: 8px;
  font-size: 0.85rem;
  color: #334155;
}

.health-service i {
  color: #64748b;
}

.health-service .p-tag {
  margin-inline-start: auto;
}

/* Tenant Details */
.tenant-details {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tenant-detail-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.35rem 0;
}

.detail-label {
  font-size: 0.85rem;
  color: #64748b;
}

.detail-code {
  font-size: 0.8rem;
  padding: 0.2rem 0.5rem;
  background: var(--surface-ground);
  border-radius: 6px;
  color: #334155;
  font-family: 'IBM Plex Mono', monospace;
}
</style>

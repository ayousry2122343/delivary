<script setup lang="ts">
import { onMounted, ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Card from 'primevue/card';
import Chart from 'primevue/chart';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Select from 'primevue/select';
import { useAuthStore } from '@/stores/auth';
import { analyticsApi, type DashboardKPIs, type TimeSeriesPoint, type TopVendor } from '@/api/analytics.api';

const { t } = useI18n();
const auth = useAuthStore();

const kpis = ref<DashboardKPIs | null>(null);
const ordersTrend = ref<TimeSeriesPoint[]>([]);
const revenueTrend = ref<TimeSeriesPoint[]>([]);
const topVendors = ref<TopVendor[]>([]);
const trendPeriod = ref('7d');
const loading = ref(true);

const periodOptions = [
  { label: '7 Days', value: '7d' },
  { label: '30 Days', value: '30d' },
  { label: '90 Days', value: '90d' },
];

// Cairo Carbon: monochrome tiles with a single brand accent (matches vendor-web's
// dashboard). No per-KPI colors — the icon treatment lives in `.stat-icon-wrap`.
const stats = computed(() => {
  if (!kpis.value) return [];
  return [
    {
      label: t('dashboard.ordersToday'),
      value: kpis.value.orderCount,
      icon: 'pi pi-shopping-cart',
    },
    {
      label: t('dashboard.revenueToday'),
      value: `${(kpis.value.revenue ?? 0).toFixed(0)} ${kpis.value.currency}`,
      icon: 'pi pi-wallet',
    },
    {
      label: t('dashboard.totalCustomers'),
      value: kpis.value.activeCustomers,
      icon: 'pi pi-users',
    },
    {
      label: t('dashboard.avgOrderValue'),
      value: `${(kpis.value.orderCount ? kpis.value.revenue / kpis.value.orderCount : 0).toFixed(0)} ${kpis.value.currency}`,
      icon: 'pi pi-chart-line',
    },
  ];
});

const ordersChartData = computed(() => ({
  labels: ordersTrend.value.map(p => new Date(p.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })),
  datasets: [{
    label: t('dashboard.orders'),
    data: ordersTrend.value.map(p => p.orderCount),
    fill: true,
    borderColor: '#FF5E1F',
    backgroundColor: 'rgba(255, 94, 31, 0.08)',
    tension: 0.4,
  }],
}));

const revenueChartData = computed(() => ({
  labels: revenueTrend.value.map(p => new Date(p.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })),
  datasets: [{
    label: t('dashboard.revenue'),
    data: revenueTrend.value.map(p => p.revenue),
    fill: true,
    borderColor: '#0F6E63',
    backgroundColor: 'rgba(15, 110, 99, 0.08)',
    tension: 0.4,
  }],
}));

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { display: false } },
    y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.04)' } },
  },
};

function periodToRange(period: string) {
  const days = period === '90d' ? 90 : period === '30d' ? 30 : 7;
  const to = new Date();
  const from = new Date(to.getTime() - days * 86_400_000);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

async function loadTrends() {
  // Backend time-series accepts from/to (NOT metric/period) and returns one row per day
  // carrying BOTH orderCount and revenue — a single call feeds both charts.
  const { from, to } = periodToRange(trendPeriod.value);
  const res = await analyticsApi.getTimeSeries({ from, to });
  ordersTrend.value = res.data.data;
  revenueTrend.value = res.data.data;
}

onMounted(async () => {
  try {
    const [kpisRes, vendorsRes] = await Promise.all([
      analyticsApi.getDashboard(),
      analyticsApi.getTopVendors({ limit: 5 }),
    ]);
    kpis.value = kpisRes.data.data;
    topVendors.value = vendorsRes.data.data;
    await loadTrends();
  } catch {
    // fallback to empty state
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="dashboard">
    <div class="page-header">
      <div>
        <h1 class="page-title font-display">{{ t('dashboard.title') }}</h1>
        <p class="page-subtitle">{{ t('dashboard.welcome', { name: auth.userDisplayName || t('app.admin') }) }}</p>
      </div>
      <Select v-model="trendPeriod" :options="periodOptions" optionLabel="label" optionValue="value" @change="loadTrends" class="period-select" />
    </div>

    <div class="bento-grid">
      <!-- KPI tiles -->
      <template v-if="kpis">
        <div v-for="stat in stats" :key="stat.label" class="bento-tile kpi-tile">
          <div class="stat-icon-wrap">
            <i :class="stat.icon" />
          </div>
          <div class="stat-body">
            <span class="stat-value num font-display">{{ stat.value }}</span>
            <span class="stat-label font-display">{{ stat.label }}</span>
          </div>
        </div>
      </template>

      <!-- Orders trend chart tile (large) -->
      <Card class="bento-tile chart-tile chart-tile--orders">
        <template #title><span class="font-display">{{ t('dashboard.ordersTrend') }}</span></template>
        <template #content>
          <div class="chart-container">
            <Chart type="line" :data="ordersChartData" :options="chartOptions" />
          </div>
        </template>
      </Card>

      <!-- Revenue trend chart tile -->
      <Card class="bento-tile chart-tile chart-tile--revenue">
        <template #title><span class="font-display">{{ t('dashboard.revenueTrend') }}</span></template>
        <template #content>
          <div class="chart-container">
            <Chart type="line" :data="revenueChartData" :options="chartOptions" />
          </div>
        </template>
      </Card>

      <!-- Recent / top vendors list tile (wide) -->
      <Card class="bento-tile vendors-tile">
        <template #title><span class="font-display">{{ t('dashboard.topVendors') }}</span></template>
        <template #content>
          <DataTable :value="topVendors" stripedRows>
            <Column field="vendorName" :header="t('vendors.name')" />
            <Column field="totalOrders" :header="t('vendors.orders')">
              <template #body="{ data }"><span class="num">{{ data.totalOrders }}</span></template>
            </Column>
            <Column field="totalRevenue" :header="t('dashboard.revenue')">
              <template #body="{ data }"><span class="num">{{ data.totalRevenue.toFixed(0) }} {{ kpis?.currency }}</span></template>
            </Column>
          </DataTable>
        </template>
      </Card>
    </div>
  </div>
</template>

<style scoped>
.dashboard { max-width: 1200px; }
.page-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 2rem; gap: 1rem; flex-wrap: wrap; }
.page-title { font-size: 1.75rem; font-weight: 800; color: var(--text-color); letter-spacing: -0.025em; }
.page-subtitle { color: var(--text-color-2); font-size: 0.95rem; margin-top: 0.25rem; }
.period-select { min-width: 130px; }

/* BENTO grid */
.bento-grid {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  grid-auto-rows: minmax(120px, auto);
  gap: 1.25rem;
  margin-bottom: 1.5rem;
}
.bento-tile {
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 1rem;
  transition: all 0.2s ease;
}
.bento-tile:hover { box-shadow: 0 8px 24px rgba(0, 0, 0, 0.06); transform: translateY(-2px); }

/* compact KPI tiles span 3 cols each */
.kpi-tile {
  grid-column: span 3;
  padding: 1.5rem;
  display: flex;
  align-items: center;
  gap: 1.25rem;
}
.stat-icon-wrap { width: 52px; height: 52px; border-radius: 14px; display: flex; align-items: center; justify-content: center; background: rgba(255, 94, 31, 0.1); color: #FF5E1F; font-size: 1.25rem; flex-shrink: 0; }
.stat-body { display: flex; flex-direction: column; }
.stat-value { font-size: 1.75rem; font-weight: 800; color: var(--text-color); line-height: 1; letter-spacing: -0.03em; }
.stat-label { font-size: 0.8rem; color: var(--text-color-2); font-weight: 500; margin-top: 0.35rem; }

/* larger chart tiles */
.chart-tile { grid-column: span 6; }
.vendors-tile { grid-column: span 12; }
.chart-container { height: 250px; position: relative; }

@media (max-width: 991px) {
  .kpi-tile { grid-column: span 6; }
  .chart-tile { grid-column: span 12; }
}
@media (max-width: 575px) {
  .kpi-tile { grid-column: span 12; }
}
</style>

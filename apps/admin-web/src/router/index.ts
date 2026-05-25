import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/auth/LoginView.vue'),
    meta: { guest: true },
  },
  {
    path: '/',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/views/dashboard/DashboardView.vue'),
      },
      {
        path: 'tenants',
        name: 'tenants',
        component: () => import('@/views/tenants/TenantsListView.vue'),
        meta: { role: 'PLATFORM_SUPER_ADMIN' },
      },
      {
        path: 'tenant-config',
        name: 'tenant-config',
        component: () => import('@/views/tenants/TenantConfigView.vue'),
      },
      {
        path: 'zones',
        name: 'zones',
        component: () => import('@/views/geography/ZonesView.vue'),
      },
      {
        path: 'vendors',
        name: 'vendors',
        component: () => import('@/views/vendors/VendorsListView.vue'),
      },
      {
        path: 'vendors/:id',
        name: 'vendor-detail',
        component: () => import('@/views/vendors/VendorDetailView.vue'),
      },
      {
        path: 'orders',
        name: 'orders',
        component: () => import('@/views/orders/OrdersListView.vue'),
      },
      {
        path: 'orders/:id',
        name: 'order-detail',
        component: () => import('@/views/orders/OrderDetailView.vue'),
      },
      {
        path: 'drivers',
        name: 'drivers',
        component: () => import('@/views/drivers/DriversListView.vue'),
      },
      {
        path: 'drivers/:id',
        name: 'driver-detail',
        component: () => import('@/views/drivers/DriverDetailView.vue'),
      },
      {
        path: 'customers',
        name: 'customers',
        component: () => import('@/views/customers/CustomersListView.vue'),
      },
      {
        path: 'customers/:id',
        name: 'customer-detail',
        component: () => import('@/views/customers/CustomerDetailView.vue'),
      },
      {
        path: 'corporate',
        name: 'corporate',
        component: () => import('@/views/corporate/CorporateListView.vue'),
      },
      {
        path: 'corporate/:id',
        name: 'corporate-detail',
        component: () => import('@/views/corporate/CorporateDetailView.vue'),
      },
      {
        path: 'promotions',
        name: 'promotions',
        component: () => import('@/views/promotions/PromotionsListView.vue'),
      },
      {
        path: 'campaigns',
        name: 'campaigns',
        component: () => import('@/views/campaigns/CampaignsListView.vue'),
      },
      {
        path: 'campaigns/:id',
        name: 'campaign-detail',
        component: () => import('@/views/campaigns/CampaignDetailView.vue'),
      },
      {
        path: 'banners',
        name: 'banners',
        component: () => import('@/views/banners/BannersListView.vue'),
      },
      {
        path: 'tickets',
        name: 'tickets',
        component: () => import('@/views/tickets/TicketsListView.vue'),
      },
      {
        path: 'tickets/:id',
        name: 'ticket-detail',
        component: () => import('@/views/tickets/TicketDetailView.vue'),
      },
      {
        path: 'pharmacy',
        name: 'pharmacy',
        component: () => import('@/views/pharmacy/PharmacyPrescriptionsView.vue'),
      },
    ],
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (!auth.user && auth.accessToken) {
    await auth.init();
  }

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if (to.meta.guest && auth.isAuthenticated) {
    return { name: 'dashboard' };
  }

  if (to.meta.role && auth.user?.role !== to.meta.role) {
    return { name: 'dashboard' };
  }
});

export default router;

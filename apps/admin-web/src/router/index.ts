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

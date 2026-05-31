<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter, useRoute } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useTenantStore } from '@/stores/tenant';
import { useTheme } from '@/composables/useTheme';
import { setLocale } from '@/i18n';
import Button from 'primevue/button';
import Menu from 'primevue/menu';
import Avatar from 'primevue/avatar';

const { t, locale } = useI18n();
const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const tenantStore = useTenantStore();
const { isDark, toggle: toggleTheme } = useTheme();
const sidebarCollapsed = ref(false);
const mobileSidebarOpen = ref(false);
const userMenu = ref();

const isSuperAdmin = computed(() => auth.user?.role === 'PLATFORM_SUPER_ADMIN');

const navGroups = computed(() => {
  const main = [
    { label: t('nav.dashboard'), icon: 'pi pi-th-large', to: '/', exact: true },
  ];

  if (isSuperAdmin.value) {
    main.push({ label: t('nav.tenants'), icon: 'pi pi-building', to: '/tenants', exact: false });
  }

  const operations = [
    { label: t('nav.orders'), icon: 'pi pi-shopping-cart', to: '/orders', exact: false },
    { label: t('nav.vendors'), icon: 'pi pi-shop', to: '/vendors', exact: false },
    { label: t('nav.drivers'), icon: 'pi pi-car', to: '/drivers', exact: false },
    { label: t('nav.customers'), icon: 'pi pi-users', to: '/customers', exact: false },
  ];

  const business = [
    { label: t('nav.corporate'), icon: 'pi pi-briefcase', to: '/corporate', exact: false },
    { label: t('nav.promotions'), icon: 'pi pi-tag', to: '/promotions', exact: false },
    { label: t('nav.campaigns'), icon: 'pi pi-megaphone', to: '/campaigns', exact: false },
    { label: t('nav.banners'), icon: 'pi pi-image', to: '/banners', exact: false },
  ];

  const support = [
    { label: t('nav.tickets'), icon: 'pi pi-comments', to: '/tickets', exact: false },
    { label: t('nav.pharmacy'), icon: 'pi pi-heart', to: '/pharmacy', exact: false },
  ];

  const management = [
    { label: t('nav.tenantConfig'), icon: 'pi pi-sliders-h', to: '/tenant-config', exact: false },
    { label: t('nav.zones'), icon: 'pi pi-map', to: '/zones', exact: false },
  ];

  return [
    { title: '', items: main },
    { title: locale.value === 'ar' ? 'العمليات' : 'Operations', items: operations },
    { title: locale.value === 'ar' ? 'الأعمال' : 'Business', items: business },
    { title: locale.value === 'ar' ? 'الدعم' : 'Support', items: support },
    { title: locale.value === 'ar' ? 'الإدارة' : 'Management', items: management },
  ];
});

const userMenuItems = ref([
  {
    items: [
      {
        label: computed(() => locale.value === 'ar' ? 'English' : 'العربية'),
        icon: 'pi pi-globe',
        command: () => setLocale(locale.value === 'ar' ? 'en' : 'ar'),
      },
      { separator: true },
      {
        label: computed(() => t('auth.logout')),
        icon: 'pi pi-sign-out',
        class: 'text-red-500',
        command: async () => {
          await auth.logout();
          router.push('/login');
        },
      },
    ],
  },
]);

function isActive(item: { to: string; exact: boolean }) {
  if (item.exact) return route.path === item.to;
  return route.path.startsWith(item.to);
}

function toggleUserMenu(event: Event) {
  userMenu.value.toggle(event);
}

function navigate(to: string) {
  router.push(to);
  mobileSidebarOpen.value = false;
}

const userInitials = computed(() => {
  const name = auth.user?.fullName || auth.user?.email || '?';
  return name.substring(0, 2).toUpperCase();
});

onMounted(() => {
  tenantStore.fetchMyTenant();
});
</script>

<template>
  <div class="layout-wrapper" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
    <!-- Mobile Overlay -->
    <div
      v-if="mobileSidebarOpen"
      class="mobile-overlay"
      @click="mobileSidebarOpen = false"
    />

    <!-- Sidebar -->
    <aside class="layout-sidebar" :class="{ 'mobile-open': mobileSidebarOpen }">
      <!-- Sidebar Header -->
      <div class="sidebar-header">
        <div class="sidebar-logo" v-show="!sidebarCollapsed">
          <div class="logo-icon">D</div>
          <div class="logo-info">
            <span class="logo-name font-display">{{ t('app.name') }}</span>
            <span class="logo-badge">{{ t('app.admin') }}</span>
          </div>
        </div>
        <div v-show="sidebarCollapsed" class="logo-icon logo-icon-only">D</div>
      </div>

      <!-- Navigation -->
      <nav class="sidebar-nav">
        <template v-for="(group, gi) in navGroups" :key="gi">
          <div v-if="group.title && !sidebarCollapsed" class="nav-group-title">
            {{ group.title }}
          </div>
          <div v-if="group.title && sidebarCollapsed" class="nav-group-divider" />

          <button
            v-for="item in group.items"
            :key="item.to"
            class="nav-item"
            :class="{ active: isActive(item) }"
            :title="sidebarCollapsed ? item.label : undefined"
            @click="navigate(item.to)"
          >
            <div class="nav-item-icon">
              <i :class="item.icon" />
            </div>
            <span v-show="!sidebarCollapsed" class="nav-item-label">{{ item.label }}</span>
          </button>
        </template>
      </nav>

      <!-- Sidebar Footer -->
      <div class="sidebar-footer">
        <button class="sidebar-user" @click="toggleUserMenu">
          <Avatar
            :label="userInitials"
            shape="circle"
            class="user-avatar"
          />
          <div v-show="!sidebarCollapsed" class="user-info">
            <span class="user-name">{{ auth.userDisplayName || t('app.admin') }}</span>
            <span class="user-role">{{ auth.user?.role?.replace(/_/g, ' ') }}</span>
          </div>
          <i v-show="!sidebarCollapsed" class="pi pi-chevron-up user-chevron" />
        </button>
        <Menu ref="userMenu" :model="userMenuItems" popup />
      </div>
    </aside>

    <!-- Main Area -->
    <div class="layout-main">
      <!-- Topbar -->
      <header class="layout-topbar">
        <div class="topbar-start">
          <Button
            icon="pi pi-bars"
            text
            rounded
            class="topbar-menu-btn sm-hidden"
            @click="mobileSidebarOpen = !mobileSidebarOpen"
          />
          <Button
            :icon="sidebarCollapsed ? 'pi pi-angle-double-right' : 'pi pi-angle-double-left'"
            text
            rounded
            severity="secondary"
            class="collapse-btn mobile-hidden"
            v-tooltip.bottom="sidebarCollapsed ? 'Expand' : 'Collapse'"
            @click="sidebarCollapsed = !sidebarCollapsed"
          />
        </div>

        <div class="topbar-end">
          <span class="topbar-tenant" v-if="tenantStore.currentTenant">
            {{ tenantStore.currentTenant?.name }}
          </span>
          <Button
            :icon="isDark ? 'pi pi-sun' : 'pi pi-moon'"
            text
            rounded
            severity="secondary"
            size="small"
            :aria-label="isDark ? t('common.lightMode') : t('common.darkMode')"
            v-tooltip.bottom="isDark ? t('common.lightMode') : t('common.darkMode')"
            @click="toggleTheme"
          />
          <Button
            :icon="locale === 'ar' ? 'pi pi-globe' : 'pi pi-globe'"
            :label="locale === 'ar' ? 'EN' : 'عر'"
            text
            rounded
            severity="secondary"
            size="small"
            @click="setLocale(locale === 'ar' ? 'en' : 'ar')"
          />
        </div>
      </header>

      <!-- Page Content -->
      <div class="layout-content">
        <router-view v-slot="{ Component }">
          <transition name="slide-up" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </div>
    </div>
  </div>
</template>

<style scoped>
.layout-wrapper {
  display: flex;
  min-height: 100vh;
}

/* ─── Sidebar ─── */
.layout-sidebar {
  width: var(--sidebar-width);
  background: var(--sidebar-bg);
  display: flex;
  flex-direction: column;
  position: fixed;
  top: 0;
  bottom: 0;
  z-index: 200;
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
}

[dir="rtl"] .layout-sidebar { right: 0; }
[dir="ltr"] .layout-sidebar { left: 0; }

.sidebar-collapsed .layout-sidebar {
  width: var(--sidebar-collapsed-width);
}

/* Sidebar Header */
.sidebar-header {
  padding: 1.25rem;
  display: flex;
  align-items: center;
  min-height: 72px;
}

.sidebar-logo {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.logo-icon {
  width: 40px;
  height: 40px;
  background: linear-gradient(135deg, #FF5E1F 0%, #F04205 100%);
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  color: white;
  font-size: 1.25rem;
  flex-shrink: 0;
  box-shadow: 0 4px 12px rgba(255, 94, 31, 0.3);
}

.logo-icon-only {
  margin: 0 auto;
}

.logo-info {
  display: flex;
  flex-direction: column;
}

.logo-name {
  font-weight: 700;
  font-size: 1.15rem;
  color: var(--sidebar-text-active);
  letter-spacing: -0.02em;
}

.logo-badge {
  font-size: 0.65rem;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--sidebar-text);
  font-weight: 600;
}

/* Navigation */
.sidebar-nav {
  flex: 1;
  padding: 0 0.75rem;
  overflow-y: auto;
  overflow-x: hidden;
}

.nav-group-title {
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--sidebar-text);
  padding: 1.5rem 0.75rem 0.5rem;
}

.nav-group-divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.06);
  margin: 0.75rem 0;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.7rem 0.75rem;
  border-radius: 10px;
  color: var(--sidebar-text);
  background: none;
  border: none;
  cursor: pointer;
  font-family: inherit;
  font-size: 0.9rem;
  font-weight: 500;
  margin-bottom: 2px;
  transition: all 0.2s ease;
  text-align: start;
}

.nav-item:hover {
  background: var(--sidebar-item-hover);
  color: var(--sidebar-text-active);
}

.nav-item.active {
  background: var(--sidebar-item-active-bg);
  color: var(--sidebar-text-active);
  box-shadow: 0 4px 12px rgba(255, 94, 31, 0.25);
}

.nav-item-icon {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1rem;
  flex-shrink: 0;
}

.nav-item-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Sidebar Footer */
.sidebar-footer {
  padding: 0.75rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.sidebar-user {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.5rem;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 12px;
  cursor: pointer;
  font-family: inherit;
  color: var(--sidebar-text);
  transition: all 0.15s ease;
}

.sidebar-user:hover {
  background: rgba(255, 255, 255, 0.08);
}

.user-avatar {
  background: linear-gradient(135deg, #FF5E1F 0%, #F04205 100%) !important;
  color: white !important;
  font-size: 0.75rem !important;
  font-weight: 700 !important;
  width: 36px !important;
  height: 36px !important;
  flex-shrink: 0;
}

.user-info {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.user-name {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--sidebar-text-active);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-role {
  font-size: 0.7rem;
  color: var(--sidebar-text);
  text-transform: capitalize;
}

.user-chevron {
  font-size: 0.7rem;
  color: var(--sidebar-text);
}

/* ─── Main Area ─── */
.layout-main {
  flex: 1;
  margin-inline-start: var(--sidebar-width);
  transition: margin 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  display: flex;
  flex-direction: column;
}

.sidebar-collapsed .layout-main {
  margin-inline-start: var(--sidebar-collapsed-width);
}

/* Topbar */
.layout-topbar {
  height: var(--topbar-height);
  background: var(--surface-card);
  border-bottom: 1px solid var(--surface-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 1.5rem;
  position: sticky;
  top: 0;
  z-index: 100;
}

.topbar-start {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.topbar-end {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.topbar-tenant {
  font-size: 0.85rem;
  color: var(--text-color-2);
  font-weight: 500;
  padding-inline-end: 0.5rem;
  border-inline-end: 1px solid var(--surface-border);
}

[dir="rtl"] .collapse-btn .pi-angle-double-left::before { content: '\e933'; }
[dir="rtl"] .collapse-btn .pi-angle-double-right::before { content: '\e930'; }

/* Content */
.layout-content {
  flex: 1;
  padding: 1.75rem 2rem;
}

/* Mobile */
.mobile-overlay {
  display: none;
}

.mobile-hidden { display: flex; }
.sm-hidden { display: none; }

@media (max-width: 991px) {
  .layout-sidebar {
    transform: translateX(-100%);
    width: var(--sidebar-width) !important;
  }
  [dir="rtl"] .layout-sidebar { transform: translateX(100%); }

  .layout-sidebar.mobile-open {
    transform: translateX(0);
  }

  .layout-main {
    margin-inline-start: 0 !important;
  }

  .mobile-overlay {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 199;
  }

  .mobile-hidden { display: none !important; }
  .sm-hidden { display: flex !important; }

  .layout-content {
    padding: 1rem;
  }
}
</style>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { useRouter } from 'vue-router';
import { setLocale } from '@/i18n';

const { t, locale } = useI18n();
const auth = useAuthStore();
const router = useRouter();

function toggleLocale() {
  setLocale(locale.value === 'ar' ? 'en' : 'ar');
}

async function handleLogout() {
  await auth.logout();
  router.push('/login');
}
</script>

<template>
  <div class="min-h-screen bg-gray-50 font-sans">
    <!-- Header -->
    <header class="bg-white shadow-sm sticky top-0 z-50">
      <div class="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
        <!-- Logo -->
        <router-link to="/" class="flex items-center gap-2">
          <div class="w-9 h-9 bg-primary-500 rounded-xl flex items-center justify-center text-white font-bold text-lg">
            D
          </div>
          <span class="text-xl font-bold text-gray-900">{{ t('app.name') }}</span>
        </router-link>

        <!-- Actions -->
        <div class="flex items-center gap-3">
          <button
            @click="toggleLocale"
            class="text-sm text-gray-500 hover:text-gray-700 transition-colors"
          >
            {{ locale === 'ar' ? 'EN' : 'عر' }}
          </button>

          <template v-if="auth.isAuthenticated">
            <span class="text-sm text-gray-600 hidden sm:inline">{{ auth.displayName }}</span>
            <button
              @click="handleLogout"
              class="text-sm text-red-500 hover:text-red-600 transition-colors"
            >
              {{ t('auth.logout') }}
            </button>
          </template>
          <template v-else>
            <router-link
              to="/login"
              class="bg-primary-500 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-primary-600 transition-colors"
            >
              {{ t('auth.login') }}
            </router-link>
          </template>
        </div>
      </div>
    </header>

    <!-- Content -->
    <main>
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>

    <!-- Bottom Nav (mobile) -->
    <nav class="fixed bottom-0 inset-x-0 bg-white border-t border-gray-200 sm:hidden z-50">
      <div class="flex justify-around py-2">
        <router-link to="/" class="flex flex-col items-center gap-0.5 text-xs text-gray-500 hover:text-primary-500" active-class="text-primary-500!">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"></path></svg>
          <span>{{ t('nav.home') }}</span>
        </router-link>
        <router-link to="/orders" class="flex flex-col items-center gap-0.5 text-xs text-gray-500 hover:text-primary-500" active-class="text-primary-500!">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>
          <span>{{ t('nav.orders') }}</span>
        </router-link>
        <router-link to="/profile" class="flex flex-col items-center gap-0.5 text-xs text-gray-500 hover:text-primary-500" active-class="text-primary-500!">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
          <span>{{ t('nav.profile') }}</span>
        </router-link>
      </div>
    </nav>
  </div>
</template>

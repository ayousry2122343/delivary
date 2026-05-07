<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';

const { t } = useI18n();
const auth = useAuthStore();

const categories = [
  { key: 'food', icon: '🍕', color: 'bg-orange-50 text-orange-600' },
  { key: 'grocery', icon: '🛒', color: 'bg-green-50 text-green-600' },
  { key: 'pharmacy', icon: '💊', color: 'bg-blue-50 text-blue-600' },
  { key: 'parcels', icon: '📦', color: 'bg-purple-50 text-purple-600' },
];
</script>

<template>
  <div class="max-w-5xl mx-auto px-4 py-6 pb-24 sm:pb-6">
    <!-- Greeting -->
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">
        {{ auth.isAuthenticated ? t('home.greeting', { name: auth.displayName }) : t('home.greetingGuest') }}
      </h1>
      <p class="text-gray-500 mt-0.5">{{ t('app.tagline') }}</p>
    </div>

    <!-- Search Bar -->
    <div class="relative mb-8">
      <svg class="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
      </svg>
      <input
        type="text"
        :placeholder="t('nav.search')"
        class="w-full ps-12 pe-4 py-3.5 bg-white border border-gray-200 rounded-2xl text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none shadow-sm transition-all"
        disabled
      />
    </div>

    <!-- Categories -->
    <section class="mb-8">
      <h2 class="text-lg font-semibold text-gray-900 mb-4">{{ t('home.categories') }}</h2>
      <div class="grid grid-cols-4 gap-3">
        <button
          v-for="cat in categories"
          :key="cat.key"
          class="flex flex-col items-center gap-2 p-4 rounded-2xl border border-gray-100 bg-white hover:shadow-md transition-shadow cursor-not-allowed opacity-70"
          disabled
        >
          <div :class="['w-14 h-14 rounded-xl flex items-center justify-center text-2xl', cat.color]">
            {{ cat.icon }}
          </div>
          <span class="text-xs font-medium text-gray-700">{{ t(`home.${cat.key}`) }}</span>
        </button>
      </div>
    </section>

    <!-- Coming Soon -->
    <section class="bg-white rounded-2xl border border-gray-100 p-8 text-center">
      <div class="w-20 h-20 bg-primary-50 rounded-full flex items-center justify-center mx-auto mb-4">
        <svg class="w-10 h-10 text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M13 10V3L4 14h7v7l9-11h-7z"></path>
        </svg>
      </div>
      <h3 class="text-xl font-bold text-gray-900 mb-2">{{ t('home.comingSoon') }}</h3>
      <p class="text-gray-500 max-w-sm mx-auto">{{ t('home.comingSoonDesc') }}</p>
    </section>
  </div>
</template>

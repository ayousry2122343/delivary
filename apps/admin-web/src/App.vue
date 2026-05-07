<script setup lang="ts">
import { onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Toast from 'primevue/toast';
import ConfirmDialog from 'primevue/confirmdialog';
import { useAuthStore } from '@/stores/auth';

const { locale } = useI18n();
const auth = useAuthStore();

watch(locale, (val) => {
  document.documentElement.lang = val;
  document.documentElement.dir = val === 'ar' ? 'rtl' : 'ltr';
}, { immediate: true });

onMounted(() => {
  auth.init();
});
</script>

<template>
  <Toast position="top-left" />
  <ConfirmDialog />
  <router-view v-slot="{ Component }">
    <transition name="fade" mode="out-in">
      <component :is="Component" />
    </transition>
  </router-view>
</template>

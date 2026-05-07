<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { setLocale } from '@/i18n';

const { t, locale } = useI18n();
const router = useRouter();
const auth = useAuthStore();

const phone = ref('');
const otp = ref('');
const step = ref<'phone' | 'otp'>('phone');
const error = ref('');

async function handleSendOtp() {
  if (!phone.value) return;
  error.value = '';
  try {
    await auth.sendOtp(phone.value);
    step.value = 'otp';
  } catch {
    error.value = t('common.error');
  }
}

async function handleVerifyOtp() {
  if (!otp.value) return;
  error.value = '';
  const success = await auth.verifyOtp(phone.value, otp.value);
  if (success) {
    router.push('/');
  } else {
    error.value = t('auth.invalidOtp');
  }
}

function goBack() {
  step.value = 'phone';
  otp.value = '';
  error.value = '';
}

function toggleLocale() {
  setLocale(locale.value === 'ar' ? 'en' : 'ar');
}
</script>

<template>
  <div class="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-primary-500 to-primary-700 px-4">
    <div class="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-sm">
      <!-- Logo -->
      <div class="text-center mb-8">
        <div class="w-16 h-16 bg-primary-500 rounded-2xl flex items-center justify-center text-white font-bold text-3xl mx-auto mb-4">
          D
        </div>
        <h1 class="text-2xl font-bold text-gray-900">{{ t('auth.welcome') }}</h1>
        <p class="text-gray-500 text-sm mt-1">
          {{ step === 'phone' ? t('auth.loginSubtitle') : t('auth.otpSubtitle', { phone }) }}
        </p>
      </div>

      <!-- Phone Step -->
      <form v-if="step === 'phone'" @submit.prevent="handleSendOtp" class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">{{ t('auth.phone') }}</label>
          <input
            v-model="phone"
            type="tel"
            dir="ltr"
            :placeholder="'+201234567890'"
            class="w-full px-4 py-3 border border-gray-300 rounded-xl text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
          />
        </div>

        <div v-if="error" class="text-red-500 text-sm text-center">{{ error }}</div>

        <button
          type="submit"
          :disabled="auth.loading || !phone"
          class="w-full bg-primary-500 text-white font-semibold py-3 rounded-xl hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <span v-if="auth.loading" class="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          <span v-else>{{ t('auth.sendOtp') }}</span>
        </button>
      </form>

      <!-- OTP Step -->
      <form v-else @submit.prevent="handleVerifyOtp" class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">{{ t('auth.otp') }}</label>
          <input
            v-model="otp"
            type="text"
            dir="ltr"
            placeholder="123456"
            maxlength="6"
            class="w-full px-4 py-3 border border-gray-300 rounded-xl text-center text-2xl tracking-[0.5em] font-mono focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
          />
        </div>

        <div v-if="error" class="text-red-500 text-sm text-center">{{ error }}</div>

        <button
          type="submit"
          :disabled="auth.loading || otp.length < 6"
          class="w-full bg-primary-500 text-white font-semibold py-3 rounded-xl hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <span v-if="auth.loading" class="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          <span v-else>{{ t('auth.verifyOtp') }}</span>
        </button>

        <button
          type="button"
          class="w-full text-sm text-gray-500 hover:text-primary-500 transition-colors"
          @click="goBack"
        >
          {{ t('auth.editPhone') }}
        </button>
      </form>
    </div>

    <!-- Language Toggle -->
    <button
      class="mt-6 text-white/70 hover:text-white text-sm transition-colors"
      @click="toggleLocale"
    >
      {{ locale === 'ar' ? 'English' : 'العربية' }}
    </button>
  </div>
</template>

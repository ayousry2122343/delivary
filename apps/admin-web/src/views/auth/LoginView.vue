<script setup lang="ts">
import { ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useToast } from 'primevue/usetoast';
import InputText from 'primevue/inputtext';
import Password from 'primevue/password';
import Button from 'primevue/button';
import Tabs from 'primevue/tabs';
import TabList from 'primevue/tablist';
import Tab from 'primevue/tab';
import TabPanels from 'primevue/tabpanels';
import TabPanel from 'primevue/tabpanel';
import { useAuthStore } from '@/stores/auth';
import { setLocale } from '@/i18n';

const { t, locale } = useI18n();
const router = useRouter();
const route = useRoute();
const toast = useToast();
const auth = useAuthStore();

const activeTab = ref('phone');
const phone = ref('');
const otp = ref('');
const otpSent = ref(false);
const email = ref('');
const password = ref('');

async function handleSendOtp() {
  if (!phone.value) return;
  try {
    await auth.sendOtp(phone.value);
    otpSent.value = true;
    toast.add({ severity: 'success', summary: t('auth.otpSent'), life: 3000 });
  } catch {
    toast.add({ severity: 'error', summary: t('common.error'), life: 3000 });
  }
}

async function handleVerifyOtp() {
  if (!otp.value) return;
  const success = await auth.verifyOtp(phone.value, otp.value);
  if (success) {
    navigateAfterLogin();
  } else {
    toast.add({ severity: 'error', summary: t('auth.invalidCredentials'), life: 3000 });
  }
}

async function handleEmailLogin() {
  if (!email.value || !password.value) return;
  const success = await auth.loginWithEmail(email.value, password.value);
  if (success) {
    navigateAfterLogin();
  } else {
    toast.add({ severity: 'error', summary: t('auth.invalidCredentials'), life: 3000 });
  }
}

function navigateAfterLogin() {
  const redirect = (route.query.redirect as string) || '/';
  router.push(redirect);
}

function toggleLocale() {
  setLocale(locale.value === 'ar' ? 'en' : 'ar');
}
</script>

<template>
  <div class="login-page">
    <div class="login-card">
      <div class="login-header">
        <div class="logo-mark">D</div>
        <h1 class="font-display">{{ t('app.name') }} {{ t('app.admin') }}</h1>
        <p>{{ t('auth.loginSubtitle') }}</p>
      </div>

      <Tabs v-model:value="activeTab">
        <TabList>
          <Tab value="phone">{{ t('auth.loginWithPhone') }}</Tab>
          <Tab value="email">{{ t('auth.loginWithEmail') }}</Tab>
        </TabList>
        <TabPanels>
          <!-- Phone OTP Login -->
          <TabPanel value="phone">
            <form @submit.prevent="otpSent ? handleVerifyOtp() : handleSendOtp()" class="login-form">
              <div class="field">
                <label>{{ t('auth.phone') }}</label>
                <InputText
                  v-model="phone"
                  :placeholder="'+201234567890'"
                  :disabled="otpSent"
                  dir="ltr"
                  class="w-full"
                />
              </div>

              <div v-if="otpSent" class="field">
                <label>{{ t('auth.otp') }}</label>
                <InputText
                  v-model="otp"
                  placeholder="123456"
                  dir="ltr"
                  class="w-full"
                  maxlength="6"
                />
              </div>

              <Button
                :label="otpSent ? t('auth.verifyOtp') : t('auth.sendOtp')"
                type="submit"
                :loading="auth.loading"
                class="w-full"
              />

              <Button
                v-if="otpSent"
                :label="t('common.back')"
                text
                class="w-full"
                @click="otpSent = false; otp = ''"
              />
            </form>
          </TabPanel>

          <!-- Email Login -->
          <TabPanel value="email">
            <form @submit.prevent="handleEmailLogin" class="login-form">
              <div class="field">
                <label>{{ t('auth.email') }}</label>
                <InputText
                  v-model="email"
                  type="email"
                  placeholder="admin@example.com"
                  dir="ltr"
                  class="w-full"
                />
              </div>

              <div class="field">
                <label>{{ t('auth.password') }}</label>
                <Password
                  v-model="password"
                  :feedback="false"
                  toggleMask
                  class="w-full"
                  inputClass="w-full"
                />
              </div>

              <Button
                :label="t('auth.login')"
                type="submit"
                :loading="auth.loading"
                class="w-full"
              />
            </form>
          </TabPanel>
        </TabPanels>
      </Tabs>

      <div class="login-footer">
        <Button
          :label="locale === 'ar' ? 'English' : 'العربية'"
          icon="pi pi-globe"
          text
          size="small"
          @click="toggleLocale"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--surface-ground) 0%, var(--surface-section) 100%);
  padding: 1rem;
}

.login-card {
  background: var(--surface-card);
  border-radius: 16px;
  padding: 2.5rem;
  width: 100%;
  max-width: 440px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.login-header {
  text-align: center;
  margin-bottom: 2rem;
}

.logo-mark {
  width: 56px;
  height: 56px;
  background: var(--delivary-primary);
  border-radius: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  color: white;
  font-size: 1.8rem;
  margin-bottom: 1rem;
}

.login-header h1 {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
  margin-bottom: 0.25rem;
}

.login-header p {
  color: var(--text-color-2);
  font-size: 0.9rem;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding-top: 0.5rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.field label {
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--text-color);
}

.w-full {
  width: 100%;
}

.login-footer {
  text-align: center;
  margin-top: 1.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--surface-border);
}
</style>

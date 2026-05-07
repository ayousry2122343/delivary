import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { authApi, type UserProfile, type AuthTokens } from '@/api/auth.api';

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(localStorage.getItem('delivary-access-token'));
  const refreshToken = ref<string | null>(localStorage.getItem('delivary-refresh-token'));
  const user = ref<UserProfile | null>(null);
  const loading = ref(false);

  const isAuthenticated = computed(() => !!accessToken.value);
  const isSuperAdmin = computed(() => user.value?.role === 'PLATFORM_SUPER_ADMIN');
  const isTenantAdmin = computed(() => user.value?.role === 'TENANT_ADMIN');
  const userDisplayName = computed(() => user.value?.fullName || user.value?.email || user.value?.phone || '');

  function setTokens(tokens: AuthTokens) {
    accessToken.value = tokens.accessToken;
    refreshToken.value = tokens.refreshToken;
    localStorage.setItem('delivary-access-token', tokens.accessToken);
    localStorage.setItem('delivary-refresh-token', tokens.refreshToken);
  }

  function clearTokens() {
    accessToken.value = null;
    refreshToken.value = null;
    user.value = null;
    localStorage.removeItem('delivary-access-token');
    localStorage.removeItem('delivary-refresh-token');
  }

  async function sendOtp(phone: string) {
    loading.value = true;
    try {
      const res = await authApi.sendOtp({ phone });
      return res.data.data.challengeId;
    } finally {
      loading.value = false;
    }
  }

  async function verifyOtp(phone: string, code: string) {
    loading.value = true;
    try {
      const res = await authApi.verifyOtp({ phone, code });
      setTokens(res.data.data);
      await fetchUser();
      return true;
    } catch {
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function loginWithEmail(email: string, password: string) {
    loading.value = true;
    try {
      const res = await authApi.emailLogin({ email, password });
      setTokens(res.data.data);
      await fetchUser();
      return true;
    } catch {
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function fetchUser() {
    try {
      const res = await authApi.getMe();
      user.value = res.data.data;
    } catch {
      clearTokens();
    }
  }

  async function refreshAccessToken(): Promise<boolean> {
    if (!refreshToken.value) return false;
    try {
      const res = await authApi.refresh(refreshToken.value);
      setTokens(res.data.data);
      return true;
    } catch {
      clearTokens();
      return false;
    }
  }

  async function logout() {
    if (refreshToken.value) {
      try {
        await authApi.logout(refreshToken.value);
      } catch {
        // ignore logout errors
      }
    }
    clearTokens();
  }

  async function init() {
    if (accessToken.value && !user.value) {
      await fetchUser();
    }
  }

  return {
    accessToken,
    refreshToken,
    user,
    loading,
    isAuthenticated,
    isSuperAdmin,
    isTenantAdmin,
    userDisplayName,
    sendOtp,
    verifyOtp,
    loginWithEmail,
    fetchUser,
    refreshAccessToken,
    logout,
    init,
  };
});

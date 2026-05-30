import axios from 'axios';
import { useAuthStore } from '@/stores/auth';

const apiClient = axios.create({
  // Endpoint paths already include the `/api/v1` prefix (see src/api/*.ts), so the
  // baseURL must NOT repeat it. Empty string -> relative `/api/v1/...` requests hit the
  // origin and are routed by the Vite dev proxy; in prod set VITE_API_URL to the bare
  // API host (e.g. https://api.delivary.com). Using `/api/v1` here double-prefixed to
  // `/api/v1/api/v1/...` (same bug fixed for customer-web in 28cf041).
  baseURL: import.meta.env.VITE_API_URL || '',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const auth = useAuthStore();
  if (auth.accessToken) {
    config.headers.Authorization = `Bearer ${auth.accessToken}`;
  }
  const slug = import.meta.env.VITE_TENANT_SLUG || localStorage.getItem('delivary-tenant-slug');
  if (slug) {
    config.headers['X-Tenant-Slug'] = slug;
  }
  config.headers['X-Client-App'] = 'admin-web';
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const auth = useAuthStore();
      const refreshed = await auth.refreshAccessToken();
      if (refreshed) {
        original.headers.Authorization = `Bearer ${auth.accessToken}`;
        return apiClient(original);
      }
      auth.logout();
    }
    return Promise.reject(error);
  },
);

export default apiClient;

import axios from 'axios';
import { useAuthStore } from '@/stores/auth';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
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
  config.headers['X-Client-App'] = 'customer-web';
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

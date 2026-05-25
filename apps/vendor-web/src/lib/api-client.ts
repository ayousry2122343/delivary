import axios from 'axios';

const apiClient = axios.create({
  baseURL: '/api',
  headers: { 'X-Client-App': 'vendor-web' },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('vendor_access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const tenantSlug = localStorage.getItem('tenant_slug') || 'demo';
  config.headers['X-Tenant-Slug'] = tenantSlug;
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refreshToken = localStorage.getItem('vendor_refresh_token');
      if (refreshToken) {
        try {
          const { data } = await axios.post('/api/auth/refresh', { refreshToken });
          localStorage.setItem('vendor_access_token', data.data.accessToken);
          localStorage.setItem('vendor_refresh_token', data.data.refreshToken);
          original.headers.Authorization = `Bearer ${data.data.accessToken}`;
          return apiClient(original);
        } catch {
          localStorage.removeItem('vendor_access_token');
          localStorage.removeItem('vendor_refresh_token');
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  },
);

export default apiClient;

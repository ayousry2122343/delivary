import axios from 'axios';

const apiClient = axios.create({
  // The API mounts every route under the global prefix `/api/v1`. vendor-web's
  // endpoint paths are version-less (e.g. `/orders/vendor`), so the version lives
  // here in the baseURL — NOT in each path. In dev the Vite proxy forwards `/api`
  // → http://localhost:3000; in prod set VITE_API_URL to the bare API host
  // (e.g. https://api.delivary.com).
  baseURL: `${import.meta.env.VITE_API_URL || ''}/api/v1`,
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
          const { data } = await axios.post(
            `${apiClient.defaults.baseURL}/auth/refresh`,
            { refreshToken },
          );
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

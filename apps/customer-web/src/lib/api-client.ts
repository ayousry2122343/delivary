import axios from 'axios';

const apiClient = axios.create({
  // Endpoint paths already include the `/api/v1` prefix (see src/api/*.ts), so the
  // baseURL must NOT repeat it. Empty string -> relative `/api/v1/...` requests hit the
  // origin and are routed by the Vite dev proxy; in prod set VITE_API_URL to the bare
  // API host (e.g. https://api.delivary.com). Using `/api/v1` here double-prefixed to
  // `/api/v1/api/v1/...`.
  baseURL: import.meta.env.VITE_API_URL || '',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

let accessToken: string | null = localStorage.getItem('delivary-access-token');
let refreshToken: string | null = localStorage.getItem('delivary-refresh-token');

export function setTokens(access: string, refresh: string) {
  accessToken = access;
  refreshToken = refresh;
  localStorage.setItem('delivary-access-token', access);
  localStorage.setItem('delivary-refresh-token', refresh);
}

export function clearTokens() {
  accessToken = null;
  refreshToken = null;
  localStorage.removeItem('delivary-access-token');
  localStorage.removeItem('delivary-refresh-token');
}

export function getRefreshToken() {
  return refreshToken;
}

apiClient.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  const slug =
    import.meta.env.VITE_TENANT_SLUG ||
    localStorage.getItem('delivary-tenant-slug');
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
    if (error.response?.status === 401 && !original._retry && refreshToken) {
      original._retry = true;
      try {
        const { data } = await axios.post(
          `${apiClient.defaults.baseURL}/api/v1/auth/refresh`,
          { refreshToken },
        );
        setTokens(data.data.accessToken, data.data.refreshToken);
        original.headers.Authorization = `Bearer ${data.data.accessToken}`;
        return apiClient(original);
      } catch {
        clearTokens();
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);

export default apiClient;

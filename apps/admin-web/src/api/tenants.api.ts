import api from './client';

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  status: string;
  planTier: string;
  trialEndsAt: string | null;
  customDomain: string | null;
  createdAt: string;
}

// GET /tenants/me returns the tenant FLAT (no wrapper, keys branding/config).
export interface TenantMe {
  id: string;
  slug: string;
  name: string;
  status: string;
  planTier: string;
  trialEndsAt: string | null;
  customDomain: string | null;
  branding: Record<string, unknown>;
  config: Record<string, unknown>;
  subscription: {
    status: string;
    planTier: string;
    currentPeriodEnd: string;
    trialEndsAt: string | null;
  } | null;
  createdAt: string;
}

export interface UpdateTenantMePayload {
  name?: string;
  branding?: Record<string, unknown>;
  config?: Record<string, unknown>;
}

export interface TenantsListResponse {
  items: Tenant[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

// GET /tenants/me/usage -> { period, metrics, limits }
export interface TenantUsage {
  period: string;
  metrics: Record<string, number>;
  limits: Record<string, number>;
}

export const tenantsApi = {
  getMe: () =>
    api.get<{ data: TenantMe }>('/api/v1/tenants/me'),

  updateMe: (data: UpdateTenantMePayload) =>
    api.patch<{ data: TenantMe }>('/api/v1/tenants/me', data),

  getUsage: () =>
    api.get<{ data: TenantUsage }>('/api/v1/tenants/me/usage'),

  list: () =>
    api.get<{ data: TenantsListResponse }>('/api/v1/admin/tenants'),

  getById: (id: string) =>
    api.get<{ data: Tenant }>(`/api/v1/admin/tenants/${id}`),

  update: (id: string, data: Partial<Tenant>) =>
    api.patch<{ data: Tenant }>(`/api/v1/admin/tenants/${id}`, data),
};

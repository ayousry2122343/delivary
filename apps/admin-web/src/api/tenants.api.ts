import api from './client';

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  status: string;
  planTier: string;
  trialEndsAt: string | null;
  customDomain: string | null;
  brandingJson: Record<string, unknown>;
  configJson: Record<string, unknown>;
  createdAt: string;
}

export interface TenantMe {
  tenant: Tenant;
  usage: {
    orders: number;
    vendors: number;
    drivers: number;
    adminUsers: number;
  };
  limits: {
    maxOrders: number;
    maxVendors: number;
    maxDrivers: number;
    maxAdminUsers: number;
  };
}

export const tenantsApi = {
  getMe: () =>
    api.get<{ data: TenantMe }>('/api/v1/tenants/me'),

  updateMe: (data: Partial<Tenant>) =>
    api.patch<{ data: Tenant }>('/api/v1/tenants/me', data),

  list: () =>
    api.get<{ data: Tenant[] }>('/api/v1/admin/tenants'),

  getById: (id: string) =>
    api.get<{ data: Tenant }>(`/api/v1/admin/tenants/${id}`),

  update: (id: string, data: Partial<Tenant>) =>
    api.patch<{ data: Tenant }>(`/api/v1/admin/tenants/${id}`, data),
};

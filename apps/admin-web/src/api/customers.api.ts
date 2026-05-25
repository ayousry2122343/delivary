import api from './client';

export type UserStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'BANNED';

export interface CustomerAddress {
  id: string;
  label: string;
  addressEn: string | null;
  addressAr: string | null;
  landmark: string | null;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  createdAt: string;
  vendor: { id: string; nameEn: string; nameAr: string };
}

export interface CustomerFavorite {
  id: string;
  vendor: { id: string; nameEn: string; nameAr: string; logoUrl: string | null } | null;
}

export interface Customer {
  id: string;
  fullName: string | null;
  phone: string | null;
  email: string | null;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
  _count?: { orders: number; addresses: number; favorites: number };
  addresses?: CustomerAddress[];
  orders?: CustomerOrder[];
  favorites?: CustomerFavorite[];
}

export interface CustomerListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: UserStatus;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const customersApi = {
  list: (params?: CustomerListQuery) =>
    api.get<PaginatedResponse<Customer>>('/api/v1/admin/customers', { params }),

  getById: (id: string) =>
    api.get<{ data: Customer }>(`/api/v1/admin/customers/${id}`),

  updateStatus: (id: string, status: UserStatus) =>
    api.patch<{ data: Customer }>(`/api/v1/admin/customers/${id}`, { status }),
};

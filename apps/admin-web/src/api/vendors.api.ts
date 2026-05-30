import api from './client';

export type VendorStatus = 'PENDING_KYC' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type VendorType = 'RESTAURANT' | 'GROCERY' | 'PHARMACY' | 'PARCELS' | 'OTHER';

export interface Vendor {
  id: string;
  nameEn: string;
  nameAr: string;
  slug: string;
  type: VendorType;
  status: VendorStatus;
  descriptionEn: string | null;
  descriptionAr: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  commissionPct: number;
  isHalal: boolean;
  contactPhone: string | null;
  contactEmail: string | null;
  avgRating: number;
  totalRatings: number;
  createdAt: string;
  updatedAt?: string;
}

export interface VendorBranch {
  id: string;
  vendorId: string;
  nameEn: string;
  nameAr: string;
  addressEn: string | null;
  addressAr: string | null;
  latitude: number;
  longitude: number;
  phone: string | null;
  status: string;
  isDefault: boolean;
}

export interface CreateBranchPayload {
  nameEn: string;
  nameAr: string;
  latitude: number;
  longitude: number;
  addressEn?: string;
  addressAr?: string;
  phone?: string;
  deliveryZoneId?: string;
  avgPrepTimeMins?: number;
  isDefault?: boolean;
  workingHours?: BranchWorkingHoursInput[];
}

export type UpdateBranchPayload = Partial<Omit<CreateBranchPayload, 'workingHours'>> & {
  status?: string;
};

export interface BranchWorkingHoursInput {
  day: string;
  openTime: string;
  closeTime: string;
  isClosed?: boolean;
}

export interface CreateVendorPayload {
  nameEn: string;
  nameAr: string;
  type?: VendorType;
  descriptionEn?: string;
  descriptionAr?: string;
  logoUrl?: string;
  coverUrl?: string;
  commissionPct?: number;
  isHalal?: boolean;
  contactPhone?: string;
  contactEmail?: string;
}

export interface UpdateVendorPayload extends Partial<CreateVendorPayload> {
  status?: VendorStatus;
}

export interface VendorListQuery {
  page?: number;
  limit?: number;
  status?: VendorStatus;
  type?: VendorType;
  search?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const vendorsApi = {
  list: (params?: VendorListQuery) =>
    api.get<PaginatedResponse<Vendor>>('/api/v1/vendors', { params }),

  getById: (id: string) =>
    api.get<{ data: Vendor }>(`/api/v1/vendors/${id}`),

  create: (data: CreateVendorPayload) =>
    api.post<{ data: Vendor }>('/api/v1/vendors', data),

  update: (id: string, data: UpdateVendorPayload) =>
    api.patch<{ data: Vendor }>(`/api/v1/vendors/${id}`, data),

  delete: (id: string) =>
    api.delete(`/api/v1/vendors/${id}`),

  getBranches: (vendorId: string) =>
    api.get<{ data: VendorBranch[] }>(`/api/v1/vendors/${vendorId}/branches`),

  createBranch: (vendorId: string, data: CreateBranchPayload) =>
    api.post<{ data: VendorBranch }>(`/api/v1/vendors/${vendorId}/branches`, data),

  updateBranch: (vendorId: string, branchId: string, data: UpdateBranchPayload) =>
    api.patch<{ data: VendorBranch }>(`/api/v1/vendors/${vendorId}/branches/${branchId}`, data),

  deleteBranch: (vendorId: string, branchId: string) =>
    api.delete(`/api/v1/vendors/${vendorId}/branches/${branchId}`),
};

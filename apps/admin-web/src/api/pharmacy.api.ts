import api from './client';

export type PrescriptionStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';

export interface PrescriptionImage {
  id: string;
  url: string;
  sortOrder: number;
}

export interface Prescription {
  id: string;
  tenantId: string;
  customerId: string;
  vendorId: string;
  status: PrescriptionStatus;
  doctorName: string | null;
  patientName: string;
  notes: string | null;
  rejectionReason: string | null;
  rejectionCount: number;
  verifiedAt: string | null;
  verifiedBy: string | null;
  images: PrescriptionImage[];
  createdAt: string;
  customer?: { fullName: string | null; phone: string | null };
  vendor?: { nameEn: string; nameAr: string };
}

export interface ControlledSubstanceProduct {
  productId: string;
  nameEn: string;
  nameAr: string;
  schedule: string;
  quantity: number;
}

export interface ControlledSubstancePrescription {
  prescriptionId: string;
  status: PrescriptionStatus;
  patientName: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
}

export interface ControlledSubstanceItem {
  orderId: string;
  orderNumber: string;
  vendorId: string;
  vendor?: { nameEn: string };
  status: string;
  createdAt: string;
  controlledItems: ControlledSubstanceProduct[];
  prescriptions: ControlledSubstancePrescription[];
}

export interface PrescriptionListQuery {
  page?: number;
  limit?: number;
  status?: PrescriptionStatus;
  vendorId?: string;
}

export interface ControlledReportQuery {
  page?: number;
  limit?: number;
  startDate?: string;
  endDate?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const pharmacyApi = {
  listPrescriptions: (params?: PrescriptionListQuery) =>
    api.get<PaginatedResponse<Prescription>>('/api/v1/pharmacy/admin/prescriptions', { params }),

  getPrescription: (id: string) =>
    api.get<{ data: Prescription }>(`/api/v1/pharmacy/prescriptions/${id}`),

  controlledReport: (params?: ControlledReportQuery) =>
    api.get<PaginatedResponse<ControlledSubstanceItem>>('/api/v1/pharmacy/admin/controlled-report', { params }),
};

import api from './client';

export type DriverStatus = 'PENDING_ONBOARDING' | 'DOCUMENTS_SUBMITTED' | 'APPROVED' | 'SUSPENDED' | 'BANNED';
export type DriverAvailability = 'OFFLINE' | 'ONLINE' | 'BUSY';
export type VehicleType = 'BICYCLE' | 'MOTORCYCLE' | 'CAR' | 'VAN';
export type DocumentStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type DriverDocumentType = 'NATIONAL_ID' | 'DRIVERS_LICENSE' | 'VEHICLE_REGISTRATION' | 'VEHICLE_INSURANCE' | 'CRIMINAL_RECORD';

export interface DriverVehicle {
  id: string;
  type: VehicleType;
  plateNumber: string;
  brand: string | null;
  model: string | null;
  color: string | null;
  year: number | null;
  isActive: boolean;
}

export interface DriverDocument {
  id: string;
  type: DriverDocumentType;
  fileUrl: string;
  status: DocumentStatus;
  reviewedBy: string | null;
  reviewNote: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface Driver {
  id: string;
  tenantId: string;
  userId: string;
  status: DriverStatus;
  availability: DriverAvailability;
  currentLat: number | null;
  currentLng: number | null;
  lastLocationAt: string | null;
  zoneId: string | null;
  totalDeliveries: number;
  averageRating: number | null;
  totalRatings: number;
  acceptanceRate: number | null;
  completionRate: number | null;
  onboardedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user?: { fullName: string | null; phone: string | null; email: string | null };
  vehicles?: DriverVehicle[];
  documents?: DriverDocument[];
}

export interface DriverListQuery {
  page?: number;
  limit?: number;
  status?: DriverStatus;
  availability?: DriverAvailability;
}

export interface ReviewDocumentPayload {
  status: 'APPROVED' | 'REJECTED';
  reviewNote?: string;
}

export interface UpdateDriverPayload {
  status?: DriverStatus;
  zoneId?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const driversApi = {
  list: (params?: DriverListQuery) =>
    api.get<PaginatedResponse<Driver>>('/api/v1/drivers', { params }),

  getById: (id: string) =>
    api.get<{ data: Driver }>(`/api/v1/drivers/${id}`),

  update: (id: string, data: UpdateDriverPayload) =>
    api.patch<{ data: Driver }>(`/api/v1/drivers/${id}`, data),

  reviewDocument: (driverId: string, docId: string, data: ReviewDocumentPayload) =>
    api.post<{ data: DriverDocument }>(`/api/v1/drivers/${driverId}/documents/${docId}/review`, data),
};

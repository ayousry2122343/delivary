import apiClient from '../lib/api-client';

export interface VendorProfile {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  type: string;
  description?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  phone: string;
  email?: string;
  isActive: boolean;
}

export interface BusinessHours {
  day: string; // SUNDAY..SATURDAY
  openTime: string; // HH:mm
  closeTime: string; // HH:mm
  isClosed: boolean;
}

// Raw API shape (VendorResponseDto from GET /vendors/me).
interface ApiVendor {
  id: string;
  nameEn: string;
  nameAr: string;
  slug: string;
  type: string;
  status: string;
  descriptionEn: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
}

function mapVendor(v: ApiVendor): VendorProfile {
  return {
    id: v.id,
    name: v.nameEn,
    nameAr: v.nameAr,
    slug: v.slug,
    type: v.type,
    description: v.descriptionEn ?? undefined,
    logoUrl: v.logoUrl ?? undefined,
    coverImageUrl: v.coverUrl ?? undefined,
    phone: v.contactPhone ?? '',
    email: v.contactEmail ?? undefined,
    isActive: v.status === 'ACTIVE',
  };
}

export const settingsApi = {
  getProfile: async (): Promise<VendorProfile> => {
    const { data } = await apiClient.get<{ data: ApiVendor }>('/vendors/me');
    return mapVendor(data.data);
  },

  updateProfile: async (
    input: Partial<{ name: string; nameAr: string; description: string; phone: string; email: string }>,
  ): Promise<VendorProfile> => {
    const { data } = await apiClient.patch<{ data: ApiVendor }>('/vendors/me', {
      ...(input.name !== undefined && { nameEn: input.name }),
      ...(input.nameAr !== undefined && { nameAr: input.nameAr }),
      ...(input.description !== undefined && { descriptionEn: input.description }),
      ...(input.phone !== undefined && { contactPhone: input.phone }),
      ...(input.email !== undefined && { contactEmail: input.email }),
    });
    return mapVendor(data.data);
  },

  // Working hours are stored per-branch; the API resolves the owner's default branch.
  getBusinessHours: async (): Promise<BusinessHours[]> => {
    const { data } = await apiClient.get<{ data: BusinessHours[] }>('/vendors/me/hours');
    return data.data;
  },

  // PUT body is the WorkingHoursDto[] array directly (replace-all).
  updateBusinessHours: (hours: BusinessHours[]) => apiClient.put('/vendors/me/hours', hours),
};

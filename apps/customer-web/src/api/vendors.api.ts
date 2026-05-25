import api from '@/lib/api-client';

export interface Vendor {
  id: string;
  name: string;
  nameAr: string | null;
  slug: string;
  type: string;
  logoUrl: string | null;
  coverUrl: string | null;
  description: string | null;
  descriptionAr: string | null;
  rating: number | null;
  reviewCount: number;
  deliveryFee: number;
  minOrder: number;
  estimatedDeliveryMin: number | null;
  estimatedDeliveryMax: number | null;
  isOpen: boolean;
  tags: string[];
}

export interface VendorDetail extends Vendor {
  address: string | null;
  phone: string | null;
  workingHours: Record<string, { open: string; close: string }> | null;
  categories: MenuCategory[];
}

export interface MenuCategory {
  id: string;
  name: string;
  nameAr: string | null;
  sortOrder: number;
  products: Product[];
}

export interface Product {
  id: string;
  name: string;
  nameAr: string | null;
  description: string | null;
  descriptionAr: string | null;
  price: number;
  imageUrl: string | null;
  isAvailable: boolean;
  categoryId: string;
  variants: ProductVariant[];
  modifiers: ProductModifier[];
}

export interface ProductVariant {
  id: string;
  name: string;
  nameAr: string | null;
  priceAdjustment: number;
}

export interface ProductModifier {
  id: string;
  name: string;
  nameAr: string | null;
  required: boolean;
  maxSelections: number;
  options: { id: string; name: string; nameAr: string | null; price: number }[];
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number };
}

export const vendorsApi = {
  list: (params?: { type?: string; search?: string; page?: number; limit?: number }) =>
    api.get<PaginatedResponse<Vendor>>('/api/v1/vendors', { params }),

  getBySlug: (slug: string) =>
    api.get<{ data: VendorDetail }>(`/api/v1/vendors/${slug}`),
};

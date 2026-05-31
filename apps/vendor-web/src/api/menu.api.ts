import apiClient from '../lib/api-client';

export interface Category {
  id: string;
  name: string;
  nameAr?: string;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
}

export interface Product {
  id: string;
  name: string;
  nameAr?: string;
  description?: string;
  price: number;
  compareAtPrice?: number;
  categoryId: string;
  imageUrl?: string;
  isAvailable: boolean;
  preparationTime?: number;
  sortOrder: number;
}

// Raw API shapes (catalog CategoryResponseDto / ProductResponseDto).
interface ApiCategory {
  id: string;
  nameEn: string;
  nameAr: string;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
}
interface ApiProduct {
  id: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string | null;
  basePrice: number;
  salePrice: number | null;
  categoryId: string;
  status: string;
  prepTimeMins: number | null;
  sortOrder: number;
  images: { url: string; isPrimary: boolean }[];
}

function mapCategory(c: ApiCategory): Category {
  return {
    id: c.id,
    name: c.nameEn,
    nameAr: c.nameAr,
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    productCount: c.productCount,
  };
}
function mapProduct(p: ApiProduct): Product {
  const primary = p.images?.find((i) => i.isPrimary) ?? p.images?.[0];
  return {
    id: p.id,
    name: p.nameEn,
    nameAr: p.nameAr,
    description: p.descriptionEn ?? undefined,
    price: p.basePrice,
    compareAtPrice: p.salePrice ?? undefined,
    categoryId: p.categoryId,
    imageUrl: primary?.url,
    isAvailable: p.status === 'ACTIVE',
    preparationTime: p.prepTimeMins ?? undefined,
    sortOrder: p.sortOrder,
  };
}

export const menuApi = {
  // Categories are vendor-scoped by path: GET /catalog/vendors/:vendorId/categories
  getCategories: async (vendorId: string): Promise<Category[]> => {
    const { data } = await apiClient.get<{ data: ApiCategory[] }>(
      `/catalog/vendors/${vendorId}/categories`,
    );
    return data.data.map(mapCategory);
  },

  createCategory: async (
    vendorId: string,
    input: { name: string; nameAr?: string; sortOrder?: number },
  ): Promise<Category> => {
    const { data } = await apiClient.post<{ data: ApiCategory }>('/catalog/categories', {
      vendorId,
      nameEn: input.name,
      nameAr: input.nameAr || input.name,
      ...(input.sortOrder !== undefined && { sortOrder: input.sortOrder }),
    });
    return mapCategory(data.data);
  },

  updateCategory: async (
    id: string,
    input: Partial<{ name: string; nameAr: string; sortOrder: number; isActive: boolean }>,
  ): Promise<Category> => {
    const { data } = await apiClient.patch<{ data: ApiCategory }>(`/catalog/categories/${id}`, {
      ...(input.name !== undefined && { nameEn: input.name }),
      ...(input.nameAr !== undefined && { nameAr: input.nameAr }),
      ...(input.sortOrder !== undefined && { sortOrder: input.sortOrder }),
      ...(input.isActive !== undefined && { isActive: input.isActive }),
    });
    return mapCategory(data.data);
  },

  deleteCategory: (id: string) => apiClient.delete(`/catalog/categories/${id}`),

  // Products list is filtered by query: GET /catalog/products?vendorId=&categoryId=
  getProducts: async (
    vendorId: string,
    params?: { categoryId?: string; page?: number; limit?: number },
  ): Promise<Product[]> => {
    const { data } = await apiClient.get<{ data: ApiProduct[]; meta: { total: number } }>(
      '/catalog/products',
      { params: { vendorId, ...params } },
    );
    return data.data.map(mapProduct);
  },

  createProduct: async (
    vendorId: string,
    input: { name: string; nameAr?: string; price: number; categoryId: string },
  ): Promise<Product> => {
    const { data } = await apiClient.post<{ data: ApiProduct }>('/catalog/products', {
      vendorId,
      categoryId: input.categoryId,
      nameEn: input.name,
      nameAr: input.nameAr || input.name,
      basePrice: input.price,
    });
    return mapProduct(data.data);
  },

  updateProduct: async (
    id: string,
    input: Partial<{ name: string; nameAr: string; price: number; categoryId: string; preparationTime: number }>,
  ): Promise<Product> => {
    const { data } = await apiClient.patch<{ data: ApiProduct }>(`/catalog/products/${id}`, {
      ...(input.name !== undefined && { nameEn: input.name }),
      ...(input.nameAr !== undefined && { nameAr: input.nameAr }),
      ...(input.price !== undefined && { basePrice: input.price }),
      ...(input.categoryId !== undefined && { categoryId: input.categoryId }),
      ...(input.preparationTime !== undefined && { prepTimeMins: input.preparationTime }),
    });
    return mapProduct(data.data);
  },

  deleteProduct: (id: string) => apiClient.delete(`/catalog/products/${id}`),

  /** Availability maps to product status (the UI has no per-branch concept): ACTIVE ⇄ OUT_OF_STOCK. */
  toggleAvailability: async (id: string, isAvailable: boolean): Promise<Product> => {
    const { data } = await apiClient.patch<{ data: ApiProduct }>(`/catalog/products/${id}`, {
      status: isAvailable ? 'ACTIVE' : 'OUT_OF_STOCK',
    });
    return mapProduct(data.data);
  },
};

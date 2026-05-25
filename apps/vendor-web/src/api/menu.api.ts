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

export const menuApi = {
  getCategories: () =>
    apiClient.get<{ data: Category[] }>('/catalog/categories'),

  createCategory: (data: { name: string; nameAr?: string; sortOrder?: number }) =>
    apiClient.post<{ data: Category }>('/catalog/categories', data),

  updateCategory: (id: string, data: Partial<Category>) =>
    apiClient.patch<{ data: Category }>(`/catalog/categories/${id}`, data),

  deleteCategory: (id: string) =>
    apiClient.delete(`/catalog/categories/${id}`),

  getProducts: (params?: { categoryId?: string; page?: number; limit?: number }) =>
    apiClient.get<{ data: Product[]; meta: { total: number } }>('/catalog/products', { params }),

  createProduct: (data: Partial<Product>) =>
    apiClient.post<{ data: Product }>('/catalog/products', data),

  updateProduct: (id: string, data: Partial<Product>) =>
    apiClient.patch<{ data: Product }>(`/catalog/products/${id}`, data),

  deleteProduct: (id: string) =>
    apiClient.delete(`/catalog/products/${id}`),

  toggleAvailability: (id: string, isAvailable: boolean) =>
    apiClient.patch(`/catalog/products/${id}`, { isAvailable }),
};

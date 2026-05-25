import api from '@/lib/api-client';
import type { Vendor } from './vendors.api';
import type { Product } from './vendors.api';

export interface SearchResults {
  vendors: Vendor[];
  products: (Product & { vendorName: string; vendorSlug: string })[];
}

export const searchApi = {
  search: (query: string, params?: { type?: string; limit?: number }) =>
    api.get<{ data: SearchResults }>('/api/v1/search', { params: { q: query, ...params } }),
};

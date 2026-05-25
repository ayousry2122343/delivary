import apiClient from '../lib/api-client';

export interface VendorKPIs {
  todayOrders: number;
  todayRevenue: number;
  pendingOrders: number;
  avgRating: number;
  avgPrepTime: number;
  acceptanceRate: number;
}

export interface DailyStats {
  date: string;
  orders: number;
  revenue: number;
}

export const analyticsApi = {
  getKPIs: () =>
    apiClient.get<{ data: VendorKPIs }>('/vendors/me/analytics/kpis'),

  getDailyStats: (params: { from: string; to: string }) =>
    apiClient.get<{ data: DailyStats[] }>('/vendors/me/analytics/daily', { params }),

  getTopProducts: (params?: { limit?: number }) =>
    apiClient.get<{ data: { productName: string; quantity: number; revenue: number }[] }>(
      '/vendors/me/analytics/top-products',
      { params },
    ),
};

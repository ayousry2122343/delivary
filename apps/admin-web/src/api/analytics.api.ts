import api from './client';

export interface DashboardKPIs {
  totalOrders: number;
  totalRevenue: number;
  totalCustomers: number;
  totalVendors: number;
  totalDrivers: number;
  ordersToday: number;
  revenueToday: number;
  averageOrderValue: number;
  averageDeliveryTime: number;
}

export interface TimeSeriesPoint {
  date: string;
  value: number;
}

export interface TopVendor {
  vendorId: string;
  vendorName: string;
  totalOrders: number;
  totalRevenue: number;
}

export interface TopProduct {
  productId: string;
  productName: string;
  vendorName: string;
  totalQuantity: number;
  totalRevenue: number;
}

export const analyticsApi = {
  getDashboard: () =>
    api.get<{ data: DashboardKPIs }>('/api/v1/analytics/dashboard'),

  getTimeSeries: (params: { metric: string; period: string; from?: string; to?: string }) =>
    api.get<{ data: TimeSeriesPoint[] }>('/api/v1/analytics/reports/time-series', { params }),

  getTopVendors: (params?: { limit?: number }) =>
    api.get<{ data: TopVendor[] }>('/api/v1/analytics/reports/top-vendors', { params }),

  getTopProducts: (params?: { limit?: number }) =>
    api.get<{ data: TopProduct[] }>('/api/v1/analytics/reports/top-products', { params }),
};

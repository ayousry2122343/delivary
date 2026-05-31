import api from './client';

// Mirrors the real backend AnalyticsService.getDashboard() result (verified 2026-05-30).
export interface DashboardKPIs {
  orderCount: number;
  revenue: number;
  currency: string;
  avgDeliveryMinutes: number | null;
  avgRating: number | null;
  activeDrivers: number;
  activeCustomers: number;
  topProducts: unknown[];
}

// One row per day; carries BOTH orderCount and revenue (backend getTimeSeries shape).
export interface TimeSeriesPoint {
  date: string;
  orderCount: number;
  revenue: number;
  avgDeliveryMinutes: number | null;
  avgRating: number | null;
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

  getTimeSeries: (params?: { from?: string; to?: string; limit?: number }) =>
    api.get<{ data: TimeSeriesPoint[] }>('/api/v1/analytics/reports/time-series', { params }),

  getTopVendors: (params?: { limit?: number }) =>
    api.get<{ data: TopVendor[] }>('/api/v1/analytics/reports/top-vendors', { params }),

  getTopProducts: (params?: { limit?: number }) =>
    api.get<{ data: TopProduct[] }>('/api/v1/analytics/reports/top-products', { params }),
};

import apiClient from '../lib/api-client';

/** Raw shape returned by GET /analytics/dashboard/vendor. */
interface DashboardResult {
  orderCount: number;
  revenue: number;
  avgDeliveryMinutes: number | null;
  avgRating: number | null;
  activeDrivers: number;
  activeCustomers: number;
  topProducts: Array<{ productId: string; name: string; quantity: number; revenue: number }>;
}

export interface VendorDashboard {
  todayOrders: number;
  todayRevenue: number;
  avgRating: number | null;
  avgDeliveryMinutes: number | null;
  activeCustomers: number;
  topProducts: Array<{ name: string; quantity: number; revenue: number }>;
}

function startOfTodayIso(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export const analyticsApi = {
  /**
   * Today's vendor dashboard. The API resolves the vendor from the JWT owner, so
   * no vendorId is passed. We pass `from = start of today` to scope to today.
   */
  getDashboard: async (): Promise<VendorDashboard> => {
    const { data } = await apiClient.get<{ data: DashboardResult }>(
      '/analytics/dashboard/vendor',
      { params: { from: startOfTodayIso() } },
    );
    const d = data.data;
    return {
      todayOrders: d.orderCount,
      todayRevenue: d.revenue,
      avgRating: d.avgRating,
      avgDeliveryMinutes: d.avgDeliveryMinutes,
      activeCustomers: d.activeCustomers,
      topProducts: d.topProducts.map((p) => ({
        name: p.name,
        quantity: p.quantity,
        revenue: p.revenue,
      })),
    };
  },
};

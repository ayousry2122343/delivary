import { Injectable } from '@nestjs/common';
import { UsageMetric } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export type UsageSnapshot = Record<UsageMetric, number>;

export interface LimitCheck {
  atLimit: boolean;
  current: number;
  /** -1 indicates the metric has no upper bound (unlimited plan). */
  limit: number;
}

@Injectable()
export class TenantUsageService {
  constructor(private readonly prisma: PrismaService) {}

  /** Increment a usage metric atomically for the current month. */
  async increment(tenantId: string, metric: UsageMetric, by = 1): Promise<void> {
    const periodMonth = this.currentPeriodMonth();
    await this.prisma.tenantUsage.upsert({
      where: { tenantId_metric_periodMonth: { tenantId, metric, periodMonth } },
      update: { count: { increment: by } },
      create: { tenantId, metric, periodMonth, count: by },
    });
  }

  /** Get current-month usage for a (tenant, metric). Returns 0 when no row exists. */
  async getCurrentUsage(tenantId: string, metric: UsageMetric): Promise<number> {
    const periodMonth = this.currentPeriodMonth();
    const row = await this.prisma.tenantUsage.findUnique({
      where: { tenantId_metric_periodMonth: { tenantId, metric, periodMonth } },
    });
    return row?.count ?? 0;
  }

  /**
   * Get all four metrics (ORDERS/VENDORS/DRIVERS/ADMIN_USERS) for the current
   * month, defaulting any unrecorded metric to 0.
   */
  async getCurrentSnapshot(tenantId: string): Promise<UsageSnapshot> {
    const rows = await this.prisma.tenantUsage.findMany({
      where: { tenantId, periodMonth: this.currentPeriodMonth() },
    });
    const snapshot: UsageSnapshot = {
      ORDERS: 0,
      VENDORS: 0,
      DRIVERS: 0,
      ADMIN_USERS: 0,
    };
    for (const r of rows) snapshot[r.metric] = r.count;
    return snapshot;
  }

  /**
   * Compare current usage to the tenant's plan limit.
   * `limit === -1` means unlimited; `atLimit` is always false in that case.
   * If the tenant has no subscription/plan, returns a non-blocking response.
   */
  async checkLimit(tenantId: string, metric: UsageMetric): Promise<LimitCheck> {
    const tenant = await this.prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      include: { subscription: { include: { plan: true } } },
    });
    const plan = tenant.subscription?.plan ?? null;
    if (!plan) {
      return { atLimit: false, current: 0, limit: -1 };
    }

    const current = await this.getCurrentUsage(tenantId, metric);
    let limit: number;
    switch (metric) {
      case 'ORDERS':
        limit = plan.maxOrdersPerMonth;
        break;
      case 'VENDORS':
        limit = plan.maxVendors;
        break;
      case 'DRIVERS':
        limit = plan.maxDrivers;
        break;
      case 'ADMIN_USERS':
        limit = plan.maxAdminUsers;
        break;
    }
    if (limit === -1) {
      return { atLimit: false, current, limit };
    }
    return { atLimit: current >= limit, current, limit };
  }

  /** Current period month in YYYY-MM (UTC-naive; matches the schema's stored format). */
  currentPeriodMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
}

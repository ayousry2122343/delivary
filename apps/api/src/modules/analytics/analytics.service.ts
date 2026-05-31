import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { DashboardQueryDto } from './dto/dashboard-query.dto';
import { TimeSeriesQueryDto } from './dto/time-series-query.dto';

export interface DashboardResult {
  orderCount: number;
  revenue: number;
  currency: string;
  avgDeliveryMinutes: number | null;
  avgRating: number | null;
  activeDrivers: number;
  activeCustomers: number;
  topProducts: Array<{ productId: string; name: string; quantity: number; revenue: number }>;
}

export interface DriverDashboardResult {
  deliveryCount: number;
  totalEarnings: number;
  avgRating: number | null;
  avgDeliveryMinutes: number | null;
}

export interface TimeSeriesPoint {
  date: string;
  orderCount: number;
  revenue: number;
  avgDeliveryMinutes: number | null;
  avgRating: number | null;
}

export interface RankingItem {
  id: string;
  name: string;
  revenue: number;
  orderCount: number;
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async getDashboard(query: DashboardQueryDto, vendorId?: string): Promise<DashboardResult> {
    const tenantId = this.requireTenant();
    const { from, to } = this.resolveDateRange(query.from, query.to);

    const orderWhere: Prisma.OrderWhereInput = {
      tenantId,
      createdAt: { gte: from, lte: to },
      ...(vendorId && { vendorId }),
    };

    const [orderCount, revenueAgg, ratingAgg] = await Promise.all([
      this.prisma.order.count({ where: orderWhere }),
      this.prisma.order.aggregate({ where: orderWhere, _sum: { total: true } }),
      this.prisma.review.aggregate({
        where: {
          tenantId,
          createdAt: { gte: from, lte: to },
          ...(vendorId && { vendorId }),
        },
        _avg: { overallRating: true },
      }),
    ]);

    const revenue = revenueAgg._sum.total ? Number(revenueAgg._sum.total) : 0;
    const avgRating = ratingAgg._avg.overallRating
      ? Number(ratingAgg._avg.overallRating)
      : null;

    const vendorFilter = vendorId
      ? Prisma.sql`AND o."vendorId" = ${vendorId}`
      : Prisma.empty;

    const [activeDriversRows, activeCustomersRows, avgDeliveryRows, topProductRows] =
      await Promise.all([
        this.prisma.$queryRaw<[{ count: bigint }?]>`
          SELECT COUNT(DISTINCT da."driverId")::bigint AS count
          FROM dispatch_assignments da
          JOIN orders o ON o.id = da."orderId"
          WHERE o."tenantId" = ${tenantId}
            AND o."createdAt" >= ${from}
            AND o."createdAt" <= ${to}
            AND da."driverId" IS NOT NULL
            ${vendorFilter}
        `,
        this.prisma.$queryRaw<[{ count: bigint }?]>`
          SELECT COUNT(DISTINCT o."userId")::bigint AS count
          FROM orders o
          WHERE o."tenantId" = ${tenantId}
            AND o."createdAt" >= ${from}
            AND o."createdAt" <= ${to}
            ${vendorFilter}
        `,
        this.prisma.$queryRaw<[{ avg: number | null }?]>`
          SELECT AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 60)::float AS avg
          FROM orders o
          WHERE o."tenantId" = ${tenantId}
            AND o."createdAt" >= ${from}
            AND o."createdAt" <= ${to}
            AND o."deliveredAt" IS NOT NULL
            ${vendorFilter}
        `,
        this.prisma.$queryRaw<
          Array<{ productId: string; name: string; quantity: bigint; revenue: number }>
        >`
          SELECT
            oi."productId",
            oi."nameEn" AS name,
            SUM(oi.quantity)::bigint AS quantity,
            SUM(oi."totalPrice")::float AS revenue
          FROM order_items oi
          JOIN orders o ON o.id = oi."orderId"
          WHERE o."tenantId" = ${tenantId}
            AND o."createdAt" >= ${from}
            AND o."createdAt" <= ${to}
            ${vendorFilter}
          GROUP BY oi."productId", oi."nameEn"
          ORDER BY quantity DESC
          LIMIT 10
        `,
      ]);

    // Display currency = the tenant's (or vendor's) operating currency, taken
    // from its most recent order. Avoids hardcoding a currency in the UI; falls
    // back to EGP (platform's primary market) when no orders exist yet.
    const currencyRow = await this.prisma.order.findFirst({
      where: vendorId ? { tenantId, vendorId } : { tenantId },
      select: { currency: true },
      orderBy: { createdAt: 'desc' },
    });

    return {
      orderCount,
      revenue,
      currency: currencyRow?.currency ?? 'EGP',
      avgDeliveryMinutes: avgDeliveryRows[0]?.avg ?? null,
      avgRating,
      activeDrivers: Number(activeDriversRows[0]?.count ?? 0),
      activeCustomers: Number(activeCustomersRows[0]?.count ?? 0),
      topProducts: topProductRows.map((r) => ({
        productId: r.productId,
        name: r.name,
        quantity: Number(r.quantity),
        revenue: Number(r.revenue),
      })),
    };
  }

  async getVendorDashboard(
    vendorId: string,
    query: DashboardQueryDto,
  ): Promise<DashboardResult> {
    return this.getDashboard(query, vendorId);
  }

  async getDriverDashboard(
    driverId: string,
    query: DashboardQueryDto,
  ): Promise<DriverDashboardResult> {
    const tenantId = this.requireTenant();
    const { from, to } = this.resolveDateRange(query.from, query.to);

    const rows = await this.prisma.$queryRaw<
      Array<{
        deliveryCount: bigint;
        totalEarnings: number | null;
        avgRating: number | null;
        avgDeliveryMinutes: number | null;
      }>
    >`
      SELECT
        COUNT(o.id)::bigint AS "deliveryCount",
        SUM(o."deliveryFee")::float AS "totalEarnings",
        AVG(r."overallRating")::float AS "avgRating",
        AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 60)::float AS "avgDeliveryMinutes"
      FROM orders o
      LEFT JOIN reviews r ON r."orderId" = o.id
      WHERE o."tenantId" = ${tenantId}
        AND o."driverId" = ${driverId}
        AND o."createdAt" >= ${from}
        AND o."createdAt" <= ${to}
        AND o."deliveredAt" IS NOT NULL
    `;

    const row = rows[0];
    return {
      deliveryCount: Number(row?.deliveryCount ?? 0),
      totalEarnings: row?.totalEarnings ?? 0,
      avgRating: row?.avgRating ?? null,
      avgDeliveryMinutes: row?.avgDeliveryMinutes ?? null,
    };
  }

  async getTimeSeries(
    query: TimeSeriesQueryDto,
    vendorId?: string,
  ): Promise<TimeSeriesPoint[]> {
    const tenantId = this.requireTenant();
    const { from, to } = this.resolveDateRange(query.from, query.to);

    const vendorFilter = vendorId
      ? Prisma.sql`AND o."vendorId" = ${vendorId}`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<
      Array<{
        date: Date;
        orderCount: bigint;
        revenue: number;
        avgDeliveryMinutes: number | null;
        avgRating: number | null;
      }>
    >`
      SELECT
        DATE(o."createdAt") AS date,
        COUNT(o.id)::bigint AS "orderCount",
        COALESCE(SUM(o.total), 0)::float AS revenue,
        AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 60)::float AS "avgDeliveryMinutes",
        AVG(r."overallRating")::float AS "avgRating"
      FROM orders o
      LEFT JOIN reviews r ON r."orderId" = o.id
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${from}
        AND o."createdAt" <= ${to}
        ${vendorFilter}
      GROUP BY DATE(o."createdAt")
      ORDER BY date ASC
    `;

    return rows.map((r) => ({
      date: r.date.toISOString().split('T')[0],
      orderCount: Number(r.orderCount),
      revenue: Number(r.revenue),
      avgDeliveryMinutes: r.avgDeliveryMinutes,
      avgRating: r.avgRating,
    }));
  }

  async getTopVendors(
    query: TimeSeriesQueryDto,
  ): Promise<{ data: RankingItem[]; total: number }> {
    const tenantId = this.requireTenant();
    const { from, to } = this.resolveDateRange(query.from, query.to);
    const limit = query.limit ?? 10;

    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; name: string; revenue: number; orderCount: bigint }>
    >`
      SELECT
        v.id,
        v."nameEn" AS name,
        COALESCE(SUM(o.total), 0)::float AS revenue,
        COUNT(o.id)::bigint AS "orderCount"
      FROM vendors v
      LEFT JOIN orders o ON o."vendorId" = v.id
        AND o."createdAt" >= ${from}
        AND o."createdAt" <= ${to}
      WHERE v."tenantId" = ${tenantId}
      GROUP BY v.id, v."nameEn"
      HAVING COUNT(o.id) > 0
      ORDER BY revenue DESC
      LIMIT ${limit}
    `;

    const data = rows.map((r) => ({
      id: r.id,
      name: r.name,
      revenue: Number(r.revenue),
      orderCount: Number(r.orderCount),
    }));

    return { data, total: data.length };
  }

  async getTopProducts(
    query: TimeSeriesQueryDto,
    vendorId?: string,
  ): Promise<{ data: RankingItem[]; total: number }> {
    const tenantId = this.requireTenant();
    const { from, to } = this.resolveDateRange(query.from, query.to);
    const limit = query.limit ?? 10;

    const vendorFilter = vendorId
      ? Prisma.sql`AND o."vendorId" = ${vendorId}`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; name: string; revenue: number; orderCount: bigint }>
    >`
      SELECT
        oi."productId" AS id,
        oi."nameEn" AS name,
        COALESCE(SUM(oi."totalPrice"), 0)::float AS revenue,
        SUM(oi.quantity)::bigint AS "orderCount"
      FROM order_items oi
      JOIN orders o ON o.id = oi."orderId"
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${from}
        AND o."createdAt" <= ${to}
        ${vendorFilter}
      GROUP BY oi."productId", oi."nameEn"
      ORDER BY revenue DESC
      LIMIT ${limit}
    `;

    const data = rows.map((r) => ({
      id: r.id,
      name: r.name,
      revenue: Number(r.revenue),
      orderCount: Number(r.orderCount),
    }));

    return { data, total: data.length };
  }

  private resolveDateRange(
    fromStr?: string,
    toStr?: string,
  ): { from: Date; to: Date } {
    const to = toStr ? new Date(toStr) : new Date();
    const from = fromStr
      ? new Date(fromStr)
      : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);

    if (from > to) {
      throw new BadRequestException('"from" must be before or equal to "to"');
    }

    const diffDays = (to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);
    if (diffDays > 365) {
      throw new BadRequestException('Date range must not exceed 365 days');
    }

    return { from, to };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}

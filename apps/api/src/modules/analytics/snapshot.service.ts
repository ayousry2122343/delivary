import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class SnapshotService {
  private readonly logger = new Logger(SnapshotService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron('0 2 * * *')
  async computeDailySnapshots(): Promise<void> {
    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    yesterday.setUTCHours(0, 0, 0, 0);

    const dayEnd = new Date(yesterday);
    dayEnd.setUTCHours(23, 59, 59, 999);

    const tenants = await this.prisma.tenant.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });

    this.logger.log(
      `Computing snapshots for ${tenants.length} tenants, date=${yesterday.toISOString().split('T')[0]}`,
    );

    for (const tenant of tenants) {
      try {
        await this.computeTenantSnapshot(tenant.id, yesterday, dayEnd);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        this.logger.error(
          `Snapshot failed for tenant ${tenant.id}: ${message}`,
        );
      }
    }
  }

  private async computeTenantSnapshot(
    tenantId: string,
    dayStart: Date,
    dayEnd: Date,
  ): Promise<void> {
    const aggregates = await this.queryAggregates(tenantId, dayStart, dayEnd);
    const topProducts = await this.queryTopProducts(tenantId, dayStart, dayEnd);

    await this.prisma.dailyAnalyticsSnapshot.upsert({
      where: {
        tenantId_vendorId_date: {
          tenantId,
          vendorId: null as unknown as string,
          date: dayStart,
        },
      },
      create: {
        tenantId,
        vendorId: null,
        date: dayStart,
        orderCount: Number(aggregates.orderCount ?? 0),
        revenue: aggregates.revenue ?? 0,
        avgDeliveryMinutes: aggregates.avgDeliveryMinutes ?? null,
        avgRating: aggregates.avgRating ?? null,
        activeDrivers: Number(aggregates.activeDrivers ?? 0),
        activeCustomers: Number(aggregates.activeCustomers ?? 0),
        topProductsJson: topProducts,
      },
      update: {
        orderCount: Number(aggregates.orderCount ?? 0),
        revenue: aggregates.revenue ?? 0,
        avgDeliveryMinutes: aggregates.avgDeliveryMinutes ?? null,
        avgRating: aggregates.avgRating ?? null,
        activeDrivers: Number(aggregates.activeDrivers ?? 0),
        activeCustomers: Number(aggregates.activeCustomers ?? 0),
        topProductsJson: topProducts,
      },
    });

    const vendors = await this.prisma.vendor.findMany({
      where: { tenantId, deletedAt: null },
      select: { id: true },
    });

    for (const vendor of vendors) {
      const vAgg = await this.queryAggregates(
        tenantId,
        dayStart,
        dayEnd,
        vendor.id,
      );
      const vTop = await this.queryTopProducts(
        tenantId,
        dayStart,
        dayEnd,
        vendor.id,
      );

      await this.prisma.dailyAnalyticsSnapshot.upsert({
        where: {
          tenantId_vendorId_date: {
            tenantId,
            vendorId: vendor.id,
            date: dayStart,
          },
        },
        create: {
          tenantId,
          vendorId: vendor.id,
          date: dayStart,
          orderCount: Number(vAgg.orderCount ?? 0),
          revenue: vAgg.revenue ?? 0,
          avgDeliveryMinutes: vAgg.avgDeliveryMinutes ?? null,
          avgRating: vAgg.avgRating ?? null,
          activeDrivers: Number(vAgg.activeDrivers ?? 0),
          activeCustomers: Number(vAgg.activeCustomers ?? 0),
          topProductsJson: vTop,
        },
        update: {
          orderCount: Number(vAgg.orderCount ?? 0),
          revenue: vAgg.revenue ?? 0,
          avgDeliveryMinutes: vAgg.avgDeliveryMinutes ?? null,
          avgRating: vAgg.avgRating ?? null,
          activeDrivers: Number(vAgg.activeDrivers ?? 0),
          activeCustomers: Number(vAgg.activeCustomers ?? 0),
          topProductsJson: vTop,
        },
      });
    }

    await this.computeDriverStats(tenantId, dayStart, dayEnd);
  }

  private async queryAggregates(
    tenantId: string,
    dayStart: Date,
    dayEnd: Date,
    vendorId?: string,
  ) {
    const vendorFilter = vendorId
      ? Prisma.sql`AND o."vendorId" = ${vendorId}`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<
      Array<{
        orderCount: bigint;
        revenue: number | null;
        avgDeliveryMinutes: number | null;
        avgRating: number | null;
        activeDrivers: bigint;
        activeCustomers: bigint;
      }>
    >`
      SELECT
        COUNT(o.id)::bigint AS "orderCount",
        SUM(o.total)::float AS revenue,
        AVG(
          CASE WHEN o."deliveredAt" IS NOT NULL
            THEN EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 60
          END
        )::float AS "avgDeliveryMinutes",
        (SELECT AVG(r."overallRating")::float FROM reviews r
         WHERE r."tenantId" = ${tenantId}
           AND r."createdAt" >= ${dayStart} AND r."createdAt" <= ${dayEnd}
           ${vendorId ? Prisma.sql`AND r."vendorId" = ${vendorId}` : Prisma.empty}
        ) AS "avgRating",
        (SELECT COUNT(DISTINCT da."driverId")::bigint FROM dispatch_assignments da
         JOIN orders o2 ON o2.id = da."orderId"
         WHERE o2."tenantId" = ${tenantId}
           AND o2."createdAt" >= ${dayStart} AND o2."createdAt" <= ${dayEnd}
           AND da."driverId" IS NOT NULL
           ${vendorId ? Prisma.sql`AND o2."vendorId" = ${vendorId}` : Prisma.empty}
        ) AS "activeDrivers",
        COUNT(DISTINCT o."userId")::bigint AS "activeCustomers"
      FROM orders o
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${dayStart}
        AND o."createdAt" <= ${dayEnd}
        ${vendorFilter}
    `;

    return (
      rows[0] ?? {
        orderCount: BigInt(0),
        revenue: 0,
        avgDeliveryMinutes: null,
        avgRating: null,
        activeDrivers: BigInt(0),
        activeCustomers: BigInt(0),
      }
    );
  }

  private async queryTopProducts(
    tenantId: string,
    dayStart: Date,
    dayEnd: Date,
    vendorId?: string,
  ): Promise<
    Array<{ productId: string; name: string; quantity: number; revenue: number }>
  > {
    const vendorFilter = vendorId
      ? Prisma.sql`AND o."vendorId" = ${vendorId}`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<
      Array<{
        productId: string;
        name: string;
        quantity: bigint;
        revenue: number;
      }>
    >`
      SELECT
        oi."productId",
        oi."nameEn" AS name,
        SUM(oi.quantity)::bigint AS quantity,
        SUM(oi."totalPrice")::float AS revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi."orderId"
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${dayStart}
        AND o."createdAt" <= ${dayEnd}
        ${vendorFilter}
      GROUP BY oi."productId", oi."nameEn"
      ORDER BY quantity DESC
      LIMIT 10
    `;

    return rows.map((r) => ({
      productId: r.productId,
      name: r.name,
      quantity: Number(r.quantity),
      revenue: Number(r.revenue),
    }));
  }

  private async computeDriverStats(
    tenantId: string,
    dayStart: Date,
    dayEnd: Date,
  ): Promise<void> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        driverId: string;
        deliveryCount: bigint;
        totalEarnings: number | null;
        avgRating: number | null;
        avgDeliveryMinutes: number | null;
      }>
    >`
      SELECT
        o."driverId" AS "driverId",
        COUNT(o.id)::bigint AS "deliveryCount",
        SUM(o."deliveryFee")::float AS "totalEarnings",
        AVG(r."overallRating")::float AS "avgRating",
        AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 60)::float AS "avgDeliveryMinutes"
      FROM orders o
      LEFT JOIN reviews r ON r."orderId" = o.id
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${dayStart}
        AND o."createdAt" <= ${dayEnd}
        AND o."driverId" IS NOT NULL
        AND o."deliveredAt" IS NOT NULL
      GROUP BY o."driverId"
    `;

    for (const row of rows) {
      await this.prisma.driverDailyStats.upsert({
        where: {
          tenantId_driverId_date: {
            tenantId,
            driverId: row.driverId,
            date: dayStart,
          },
        },
        create: {
          tenantId,
          driverId: row.driverId,
          date: dayStart,
          deliveryCount: Number(row.deliveryCount),
          totalEarnings: row.totalEarnings ?? 0,
          avgRating: row.avgRating,
          avgDeliveryMinutes: row.avgDeliveryMinutes,
        },
        update: {
          deliveryCount: Number(row.deliveryCount),
          totalEarnings: row.totalEarnings ?? 0,
          avgRating: row.avgRating,
          avgDeliveryMinutes: row.avgDeliveryMinutes,
        },
      });
    }
  }
}

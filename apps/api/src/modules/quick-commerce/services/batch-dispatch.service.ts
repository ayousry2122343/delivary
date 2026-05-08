import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma, BatchStatus, DispatchStatus, DriverAvailability, OrderStatus } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';

const OFFER_TIMEOUT_SECONDS = 30;
const MAX_BATCH_ATTEMPTS = 5;
const BATCH_COLLECTION_WINDOW_MS = 2 * 60 * 1000;
const STALE_BATCH_MINUTES = 5;

@Injectable()
export class BatchDispatchService {
  private readonly logger = new Logger(BatchDispatchService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findOrCreateBatch(
    orderId: string,
    zoneId: string,
    tenantId: string,
  ) {
    const existing = await this.prisma.riderBatch.findFirst({
      where: {
        tenantId,
        zoneId,
        status: BatchStatus.PENDING,
      },
      include: { assignments: { select: { id: true } } },
    });

    if (existing && existing.assignments.length < existing.maxOrders) {
      await this.prisma.dispatchAssignment.create({
        data: {
          tenantId,
          orderId,
          status: DispatchStatus.SEARCHING,
          batchId: existing.id,
          attempt: 1,
        },
      });

      if (existing.assignments.length + 1 >= existing.maxOrders) {
        setTimeout(() => this.assignBatch(existing.id, tenantId).catch(() => {}), 0);
      }

      return existing;
    }

    const batch = await this.prisma.riderBatch.create({
      data: { tenantId, zoneId, status: BatchStatus.PENDING },
    });

    await this.prisma.dispatchAssignment.create({
      data: {
        tenantId,
        orderId,
        status: DispatchStatus.SEARCHING,
        batchId: batch.id,
        attempt: 1,
      },
    });

    setTimeout(async () => {
      const current = await this.prisma.riderBatch.findUnique({ where: { id: batch.id } });
      if (current?.status === BatchStatus.PENDING) {
        await this.assignBatch(batch.id, tenantId).catch((e) =>
          this.logger.warn(`Auto-assign failed for batch ${batch.id}: ${e.message}`),
        );
      }
    }, BATCH_COLLECTION_WINDOW_MS);

    return batch;
  }

  async assignBatch(batchId: string, tenantId: string): Promise<void> {
    const batch = await this.prisma.riderBatch.findUnique({
      where: { id: batchId },
      include: {
        assignments: {
          include: {
            order: {
              select: { id: true, branchId: true },
            },
          },
        },
      },
    });
    if (!batch) throw new NotFoundException(`Batch ${batchId} not found`);
    if (batch.status !== BatchStatus.PENDING) return;

    const firstOrder = batch.assignments[0]?.order;
    if (!firstOrder?.branchId) throw new BadRequestException('No branch on batch orders');

    const branch = await this.prisma.vendorBranch.findUnique({
      where: { id: firstOrder.branchId },
      select: { latitude: true, longitude: true },
    });
    if (!branch) throw new NotFoundException('Branch not found');

    await this.optimizeRoute(batchId, Number(branch.latitude), Number(branch.longitude));

    const drivers = await this.prisma.$queryRaw<
      { id: string; userId: string; distanceKm: number }[]
    >`
      SELECT
        dp.id,
        dp."userId",
        ST_Distance(
          ST_SetSRID(ST_MakePoint(dp."currentLng"::float8, dp."currentLat"::float8), 4326)::geography,
          ST_SetSRID(ST_MakePoint(${Number(branch.longitude)}::float8, ${Number(branch.latitude)}::float8), 4326)::geography
        ) / 1000.0 AS "distanceKm"
      FROM driver_profiles dp
      WHERE dp."tenantId" = ${tenantId}
        AND dp.availability = 'ONLINE'
        AND dp.status = 'APPROVED'
        AND dp."currentLat" IS NOT NULL
        AND dp."currentLng" IS NOT NULL
      ORDER BY "distanceKm" ASC
      LIMIT 1
    `;

    if (drivers.length === 0) {
      this.logger.warn(`No drivers available for batch ${batchId}`);
      return;
    }

    const driver = drivers[0];

    await this.prisma.$transaction(async (tx) => {
      await tx.riderBatch.update({
        where: { id: batchId },
        data: { status: BatchStatus.ASSIGNED },
      });

      await tx.dispatchAssignment.updateMany({
        where: { batchId, status: DispatchStatus.SEARCHING },
        data: {
          driverId: driver.id,
          status: DispatchStatus.OFFERED,
          offeredAt: new Date(),
          expiresAt: new Date(Date.now() + OFFER_TIMEOUT_SECONDS * 1000),
          distanceKm: driver.distanceKm,
        },
      });

      await tx.driverProfile.update({
        where: { id: driver.id },
        data: { availability: DriverAvailability.BUSY },
      });
    });
  }

  async driverRespondBatch(
    driverUserId: string,
    batchId: string,
    accept: boolean,
    tenantId: string,
  ): Promise<void> {
    const driverProfile = await this.prisma.driverProfile.findUnique({
      where: { userId: driverUserId },
    });
    if (!driverProfile) throw new NotFoundException('Driver profile not found');

    const batch = await this.prisma.riderBatch.findFirst({
      where: { id: batchId, tenantId, status: BatchStatus.ASSIGNED },
      include: { assignments: { select: { id: true, orderId: true } } },
    });
    if (!batch) throw new NotFoundException('Batch not found or not assigned');

    if (accept) {
      await this.prisma.$transaction(async (tx) => {
        await tx.riderBatch.update({
          where: { id: batchId },
          data: { status: BatchStatus.IN_PROGRESS, driverId: driverProfile.id, assignedAt: new Date() },
        });

        await tx.dispatchAssignment.updateMany({
          where: { batchId, status: DispatchStatus.OFFERED },
          data: { status: DispatchStatus.ACCEPTED, respondedAt: new Date() },
        });

        for (const assignment of batch.assignments) {
          await tx.order.update({
            where: { id: assignment.orderId },
            data: { driverId: driverProfile.userId },
          });
        }
      });
    } else {
      await this.prisma.$transaction(async (tx) => {
        await tx.dispatchAssignment.updateMany({
          where: { batchId, status: DispatchStatus.OFFERED },
          data: { status: DispatchStatus.REJECTED, respondedAt: new Date(), note: 'Rejected by driver' },
        });

        await tx.driverProfile.update({
          where: { id: driverProfile.id },
          data: { availability: DriverAvailability.ONLINE },
        });

        await tx.riderBatch.update({
          where: { id: batchId },
          data: { status: BatchStatus.PENDING },
        });
      });

      const currentAttempt = await this.prisma.dispatchAssignment.count({
        where: { batchId },
      });
      if (currentAttempt / batch.assignments.length < MAX_BATCH_ATTEMPTS) {
        for (const assignment of batch.assignments) {
          await this.prisma.dispatchAssignment.create({
            data: {
              tenantId,
              orderId: assignment.orderId,
              status: DispatchStatus.SEARCHING,
              batchId,
              attempt: Math.floor(currentAttempt / batch.assignments.length) + 1,
            },
          });
        }
        await this.assignBatch(batchId, tenantId).catch(() => {});
      }
    }
  }

  async completeBatchOrder(
    batchId: string,
    orderId: string,
    tenantId: string,
  ): Promise<{ batchCompleted: boolean }> {
    const batch = await this.prisma.riderBatch.findFirst({
      where: { id: batchId, tenantId, status: BatchStatus.IN_PROGRESS },
      include: { assignments: { where: { status: DispatchStatus.ACCEPTED }, select: { orderId: true } } },
    });
    if (!batch) throw new NotFoundException('Batch not found or not in progress');

    const orderInBatch = batch.assignments.some((a) => a.orderId === orderId);
    if (!orderInBatch) throw new BadRequestException('Order is not in this batch');

    const now = new Date();
    await this.prisma.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.DELIVERED, deliveredAt: now },
    });

    await this.prisma.orderStatusHistory.create({
      data: {
        orderId,
        fromStatus: OrderStatus.ON_THE_WAY,
        toStatus: OrderStatus.DELIVERED,
        note: 'Delivered via batch dispatch',
      },
    });

    const remainingOrders = await this.prisma.order.count({
      where: {
        id: { in: batch.assignments.map((a) => a.orderId) },
        status: { not: OrderStatus.DELIVERED },
      },
    });

    if (remainingOrders === 0) {
      await this.prisma.riderBatch.update({
        where: { id: batchId },
        data: { status: BatchStatus.COMPLETED, completedAt: now },
      });

      if (batch.driverId) {
        await this.prisma.driverProfile.update({
          where: { id: batch.driverId },
          data: { availability: DriverAvailability.ONLINE },
        });
      }

      return { batchCompleted: true };
    }

    return { batchCompleted: false };
  }

  async optimizeRoute(
    batchId: string,
    branchLat: number,
    branchLng: number,
  ): Promise<void> {
    const batch = await this.prisma.riderBatch.findUnique({
      where: { id: batchId },
      include: {
        assignments: {
          include: {
            order: {
              include: { address: { select: { latitude: true, longitude: true } } },
            },
          },
        },
      },
    });
    if (!batch) return;

    const stops = batch.assignments
      .filter((a) => a.order.address)
      .map((a) => ({
        orderId: a.orderId,
        lat: Number(a.order.address!.latitude),
        lng: Number(a.order.address!.longitude),
      }));

    if (stops.length === 0) return;

    const ordered: typeof stops = [];
    let currentLat = branchLat;
    let currentLng = branchLng;
    const remaining = [...stops];

    while (remaining.length > 0) {
      let nearestIdx = 0;
      let nearestDist = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const dist = Math.sqrt(
          (remaining[i].lat - currentLat) ** 2 + (remaining[i].lng - currentLng) ** 2,
        );
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestIdx = i;
        }
      }
      const next = remaining.splice(nearestIdx, 1)[0];
      ordered.push(next);
      currentLat = next.lat;
      currentLng = next.lng;
    }

    const routeJson = ordered.map((s, i) => ({
      orderId: s.orderId,
      lat: s.lat,
      lng: s.lng,
      sequence: i + 1,
    }));

    await this.prisma.riderBatch.update({
      where: { id: batchId },
      data: { routeJson },
    });
  }

  async getBatchById(batchId: string, tenantId: string) {
    const batch = await this.prisma.riderBatch.findFirst({
      where: { id: batchId, tenantId },
      include: {
        assignments: {
          where: { status: { in: [DispatchStatus.OFFERED, DispatchStatus.ACCEPTED] } },
          include: {
            order: {
              select: { id: true, orderNumber: true, status: true,
                address: { select: { latitude: true, longitude: true } } },
            },
          },
        },
        driver: { select: { id: true, userId: true, currentLat: true, currentLng: true } },
      },
    });
    if (!batch) throw new NotFoundException('Batch not found');

    const route = (batch.routeJson as any[]) ?? [];
    return {
      id: batch.id,
      tenantId: batch.tenantId,
      driverId: batch.driverId,
      zoneId: batch.zoneId,
      status: batch.status,
      maxOrders: batch.maxOrders,
      orderCount: batch.assignments.length,
      routeJson: batch.routeJson,
      assignedAt: batch.assignedAt?.toISOString() ?? null,
      completedAt: batch.completedAt?.toISOString() ?? null,
      createdAt: batch.createdAt.toISOString(),
      updatedAt: batch.updatedAt.toISOString(),
      orders: batch.assignments.map((a) => {
        const seq = route.find((r: any) => r.orderId === a.orderId)?.sequence ?? 0;
        return {
          orderId: a.order.id,
          orderNumber: a.order.orderNumber,
          status: a.order.status,
          deliveryLat: a.order.address ? Number(a.order.address.latitude) : null,
          deliveryLng: a.order.address ? Number(a.order.address.longitude) : null,
          sequence: seq,
        };
      }),
      driver: batch.driver
        ? {
            id: batch.driver.id,
            userId: batch.driver.userId,
            currentLat: batch.driver.currentLat ? Number(batch.driver.currentLat) : null,
            currentLng: batch.driver.currentLng ? Number(batch.driver.currentLng) : null,
          }
        : null,
    };
  }

  async listBatches(
    tenantId: string,
    query: { status?: BatchStatus; zoneId?: string; page?: number; limit?: number },
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.RiderBatchWhereInput = {
      tenantId,
      ...(query.status && { status: query.status }),
      ...(query.zoneId && { zoneId: query.zoneId }),
    };

    const [batches, total] = await Promise.all([
      this.prisma.riderBatch.findMany({
        where, skip, take: limit,
        orderBy: { createdAt: 'desc' },
        include: { assignments: { select: { id: true } } },
      }),
      this.prisma.riderBatch.count({ where }),
    ]);

    return {
      data: batches.map((b) => ({
        id: b.id,
        tenantId: b.tenantId,
        driverId: b.driverId,
        zoneId: b.zoneId,
        status: b.status,
        maxOrders: b.maxOrders,
        orderCount: b.assignments.length,
        routeJson: b.routeJson,
        assignedAt: b.assignedAt?.toISOString() ?? null,
        completedAt: b.completedAt?.toISOString() ?? null,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      })),
      total,
    };
  }

  async getMyBatch(driverUserId: string, tenantId: string) {
    const dp = await this.prisma.driverProfile.findUnique({ where: { userId: driverUserId } });
    if (!dp) throw new NotFoundException('Driver profile not found');

    const batch = await this.prisma.riderBatch.findFirst({
      where: {
        tenantId,
        driverId: dp.id,
        status: { in: [BatchStatus.ASSIGNED, BatchStatus.IN_PROGRESS] },
      },
    });
    if (!batch) return null;

    return this.getBatchById(batch.id, tenantId);
  }

  @Cron('*/1 * * * *')
  async staleBatchCleanup(): Promise<void> {
    const cutoff = new Date(Date.now() - STALE_BATCH_MINUTES * 60 * 1000);
    const staleBatches = await this.prisma.riderBatch.findMany({
      where: {
        status: BatchStatus.PENDING,
        createdAt: { lt: cutoff },
      },
    });

    for (const batch of staleBatches) {
      this.logger.warn(`Force-assigning stale batch ${batch.id}`);
      await this.assignBatch(batch.id, batch.tenantId).catch((e) =>
        this.logger.error(`Failed to force-assign batch ${batch.id}: ${e.message}`),
      );
    }
  }
}

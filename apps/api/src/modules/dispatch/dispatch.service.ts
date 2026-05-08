import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma, DispatchStatus, DriverAvailability, OrderStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import {
  CreateDispatchDto,
  DriverRespondDto,
  ManualAssignDto,
  DispatchListQueryDto,
  DispatchResponseDto,
} from './dto/dispatch.dto';

const OFFER_TIMEOUT_SECONDS = 30;
const MAX_ATTEMPTS = 5;

interface NearestDriver {
  id: string;
  userId: string;
  currentLat: number;
  currentLng: number;
  distanceKm: number;
}

@Injectable()
export class DispatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async findNearestDrivers(
    branchLat: number,
    branchLng: number,
    tenantId: string,
    excludeIds: string[],
    limit: number = 5,
  ): Promise<NearestDriver[]> {
    const excludePlaceholders =
      excludeIds.length > 0
        ? excludeIds.map((_, i) => `$${i + 4}`).join(', ')
        : `''`;

    const params: (string | number)[] = [tenantId, branchLng, branchLat];
    if (excludeIds.length > 0) {
      params.push(...excludeIds);
    }
    const limitParamIdx = params.length + 1;
    params.push(limit);

    const query = `
      SELECT
        dp.id,
        dp."userId",
        dp."currentLat"::float8 AS "currentLat",
        dp."currentLng"::float8 AS "currentLng",
        ST_Distance(
          ST_SetSRID(ST_MakePoint(dp."currentLng"::float8, dp."currentLat"::float8), 4326)::geography,
          ST_SetSRID(ST_MakePoint($2::float8, $3::float8), 4326)::geography
        ) / 1000.0 AS "distanceKm"
      FROM driver_profiles dp
      WHERE dp."tenantId" = $1
        AND dp.availability = 'ONLINE'
        AND dp.status = 'APPROVED'
        AND dp.id NOT IN (${excludePlaceholders})
        AND dp."currentLat" IS NOT NULL
        AND dp."currentLng" IS NOT NULL
      ORDER BY "distanceKm" ASC
      LIMIT $${limitParamIdx}
    `;

    const rows = await this.prisma.$queryRawUnsafe<NearestDriver[]>(query, ...params);
    return rows;
  }

  async createDispatch(dto: CreateDispatchDto): Promise<DispatchResponseDto> {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, tenantId },
      include: { branch: { select: { latitude: true, longitude: true } } },
    });
    if (!order) throw new NotFoundException(`Order ${dto.orderId} not found`);

    if (order.driverId) {
      throw new BadRequestException('Order already has a driver assigned');
    }

    const existingActive = await this.prisma.dispatchAssignment.findFirst({
      where: {
        orderId: dto.orderId,
        status: { in: [DispatchStatus.SEARCHING, DispatchStatus.OFFERED] },
      },
    });
    if (existingActive) {
      throw new BadRequestException('Order already has an active dispatch');
    }

    const previousAttempts = await this.prisma.dispatchAssignment.findMany({
      where: { orderId: dto.orderId, status: DispatchStatus.REJECTED },
      select: { driverId: true },
    });
    const excludeIds = previousAttempts
      .map((a) => a.driverId)
      .filter((id): id is string => id !== null);

    const branchLat = order.branch ? Number(order.branch.latitude) : 30.0444;
    const branchLng = order.branch ? Number(order.branch.longitude) : 31.2357;

    const nearestDrivers = await this.findNearestDrivers(
      branchLat,
      branchLng,
      tenantId,
      excludeIds,
      1,
    );

    if (nearestDrivers.length === 0) {
      const assignment = await this.prisma.dispatchAssignment.create({
        data: {
          tenantId,
          orderId: dto.orderId,
          status: DispatchStatus.SEARCHING,
          attempt: excludeIds.length + 1,
          note: 'No available drivers found',
        },
        include: { driver: true },
      });
      return this.toDto(assignment);
    }

    const driver = nearestDrivers[0];
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OFFER_TIMEOUT_SECONDS * 1000);

    const assignment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.dispatchAssignment.create({
        data: {
          tenantId,
          orderId: dto.orderId,
          driverId: driver.id,
          status: DispatchStatus.OFFERED,
          attempt: excludeIds.length + 1,
          distanceKm: driver.distanceKm,
          offeredAt: now,
          expiresAt,
        },
        include: { driver: true },
      });

      await tx.driverProfile.update({
        where: { id: driver.id },
        data: { availability: DriverAvailability.BUSY },
      });

      return created;
    });

    return this.toDto(assignment);
  }

  async driverRespond(
    driverUserId: string,
    dto: DriverRespondDto,
  ): Promise<DispatchResponseDto> {
    const tenantId = this.requireTenant();

    const driverProfile = await this.prisma.driverProfile.findUnique({
      where: { userId: driverUserId },
    });
    if (!driverProfile) throw new NotFoundException('Driver profile not found');

    const assignment = await this.prisma.dispatchAssignment.findFirst({
      where: {
        id: dto.assignmentId,
        tenantId,
        driverId: driverProfile.id,
        status: DispatchStatus.OFFERED,
      },
    });
    if (!assignment) throw new NotFoundException('Assignment not found or not offered to you');

    const now = new Date();

    if (dto.accept) {
      const updated = await this.prisma.$transaction(async (tx) => {
        const result = await tx.dispatchAssignment.update({
          where: { id: assignment.id },
          data: {
            status: DispatchStatus.ACCEPTED,
            respondedAt: now,
            note: dto.note,
          },
          include: { driver: true },
        });

        const shouldAccept = await this.shouldAcceptOrder(tx, assignment.orderId);

        await tx.order.update({
          where: { id: assignment.orderId },
          data: {
            driverId: driverProfile.userId,
            ...(shouldAccept
              ? { status: OrderStatus.ACCEPTED, acceptedAt: now }
              : {}),
          },
        });

        if (shouldAccept) {
          await tx.orderStatusHistory.create({
            data: {
              orderId: assignment.orderId,
              fromStatus: OrderStatus.PENDING,
              toStatus: OrderStatus.ACCEPTED,
              changedBy: driverProfile.userId,
              note: 'Driver accepted dispatch',
            },
          });
        }

        return result;
      });

      return this.toDto(updated);
    }

    // Reject
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.dispatchAssignment.update({
        where: { id: assignment.id },
        data: {
          status: DispatchStatus.REJECTED,
          respondedAt: now,
          note: dto.note ?? 'Rejected by driver',
        },
        include: { driver: true },
      });

      await tx.driverProfile.update({
        where: { id: driverProfile.id },
        data: { availability: DriverAvailability.ONLINE },
      });

      return result;
    });

    // Auto-retry with next driver if under max attempts
    if (assignment.attempt < MAX_ATTEMPTS) {
      try {
        await this.createDispatch({ orderId: assignment.orderId });
      } catch {
        // No more drivers available — assignment stays in SEARCHING
      }
    }

    return this.toDto(updated);
  }

  async manualAssign(dto: ManualAssignDto): Promise<DispatchResponseDto> {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, tenantId },
    });
    if (!order) throw new NotFoundException(`Order ${dto.orderId} not found`);

    const driver = await this.prisma.driverProfile.findFirst({
      where: { id: dto.driverId, tenantId, status: 'APPROVED' },
    });
    if (!driver) throw new NotFoundException(`Driver ${dto.driverId} not found or not approved`);

    // Cancel any existing active dispatches
    await this.prisma.dispatchAssignment.updateMany({
      where: {
        orderId: dto.orderId,
        status: { in: [DispatchStatus.SEARCHING, DispatchStatus.OFFERED] },
      },
      data: { status: DispatchStatus.CANCELLED, note: 'Cancelled — manual assignment' },
    });

    const now = new Date();
    const assignment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.dispatchAssignment.create({
        data: {
          tenantId,
          orderId: dto.orderId,
          driverId: dto.driverId,
          status: DispatchStatus.ACCEPTED,
          attempt: 1,
          offeredAt: now,
          respondedAt: now,
          note: 'Manual assignment by admin',
        },
        include: { driver: true },
      });

      await tx.order.update({
        where: { id: dto.orderId },
        data: { driverId: driver.userId },
      });

      await tx.driverProfile.update({
        where: { id: dto.driverId },
        data: { availability: DriverAvailability.BUSY },
      });

      return created;
    });

    return this.toDto(assignment);
  }

  async cancelDispatch(orderId: string): Promise<{ cancelled: number }> {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId },
    });
    if (!order) throw new NotFoundException(`Order ${orderId} not found`);

    const activeAssignments = await this.prisma.dispatchAssignment.findMany({
      where: {
        orderId,
        status: { in: [DispatchStatus.SEARCHING, DispatchStatus.OFFERED] },
      },
      select: { id: true, driverId: true },
    });

    // Release any busy drivers
    const driverIds = activeAssignments
      .map((a) => a.driverId)
      .filter((id): id is string => id !== null);

    if (driverIds.length > 0) {
      await this.prisma.driverProfile.updateMany({
        where: { id: { in: driverIds } },
        data: { availability: DriverAvailability.ONLINE },
      });
    }

    const result = await this.prisma.dispatchAssignment.updateMany({
      where: {
        orderId,
        status: { in: [DispatchStatus.SEARCHING, DispatchStatus.OFFERED] },
      },
      data: { status: DispatchStatus.CANCELLED, note: 'Dispatch cancelled' },
    });

    return { cancelled: result.count };
  }

  async getByOrder(orderId: string): Promise<DispatchResponseDto[]> {
    const tenantId = this.requireTenant();

    const assignments = await this.prisma.dispatchAssignment.findMany({
      where: { orderId, tenantId },
      include: { driver: true },
      orderBy: { createdAt: 'asc' },
    });

    return assignments.map((a) => this.toDto(a));
  }

  async getMyAssignment(driverUserId: string): Promise<DispatchResponseDto | null> {
    const tenantId = this.requireTenant();

    const driverProfile = await this.prisma.driverProfile.findUnique({
      where: { userId: driverUserId },
    });
    if (!driverProfile) throw new NotFoundException('Driver profile not found');

    const assignment = await this.prisma.dispatchAssignment.findFirst({
      where: {
        tenantId,
        driverId: driverProfile.id,
        status: { in: [DispatchStatus.OFFERED, DispatchStatus.ACCEPTED] },
      },
      include: { driver: true },
      orderBy: { createdAt: 'desc' },
    });

    return assignment ? this.toDto(assignment) : null;
  }

  async list(
    query: DispatchListQueryDto,
  ): Promise<{ data: DispatchResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.DispatchAssignmentWhereInput = {
      tenantId,
      ...(query.status && { status: query.status }),
      ...(query.orderId && { orderId: query.orderId }),
    };

    const [assignments, total] = await Promise.all([
      this.prisma.dispatchAssignment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { driver: true },
      }),
      this.prisma.dispatchAssignment.count({ where }),
    ]);

    return { data: assignments.map((a) => this.toDto(a)), total };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private async shouldAcceptOrder(
    tx: Prisma.TransactionClient,
    orderId: string,
  ): Promise<boolean> {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { status: true },
    });
    return order?.status === OrderStatus.PENDING;
  }

  private toDto(assignment: {
    id: string;
    tenantId: string;
    orderId: string;
    driverId: string | null;
    status: DispatchStatus;
    attempt: number;
    distanceKm: Prisma.Decimal | null;
    offeredAt: Date | null;
    respondedAt: Date | null;
    expiresAt: Date | null;
    note: string | null;
    createdAt: Date;
    updatedAt: Date;
    driver: {
      id: string;
      userId: string;
      availability: string;
      currentLat: Prisma.Decimal | null;
      currentLng: Prisma.Decimal | null;
    } | null;
  }): DispatchResponseDto {
    return {
      id: assignment.id,
      tenantId: assignment.tenantId,
      orderId: assignment.orderId,
      driverId: assignment.driverId,
      status: assignment.status,
      attempt: assignment.attempt,
      distanceKm: assignment.distanceKm ? Number(assignment.distanceKm) : null,
      offeredAt: assignment.offeredAt?.toISOString() ?? null,
      respondedAt: assignment.respondedAt?.toISOString() ?? null,
      expiresAt: assignment.expiresAt?.toISOString() ?? null,
      note: assignment.note,
      createdAt: assignment.createdAt.toISOString(),
      updatedAt: assignment.updatedAt.toISOString(),
      driver: assignment.driver
        ? {
            id: assignment.driver.id,
            userId: assignment.driver.userId,
            availability: assignment.driver.availability,
            currentLat: assignment.driver.currentLat
              ? Number(assignment.driver.currentLat)
              : null,
            currentLng: assignment.driver.currentLng
              ? Number(assignment.driver.currentLng)
              : null,
          }
        : null,
    };
  }
}

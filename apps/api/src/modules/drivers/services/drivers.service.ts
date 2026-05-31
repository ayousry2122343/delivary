import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type { DriverProfile, DriverVehicle, DriverDocument, Prisma } from '@prisma/client';
import { DriverAvailability, DriverStatus } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  CreateDriverProfileDto,
  UpdateDriverProfileDto,
  UpdateLocationDto,
  ToggleAvailabilityDto,
  DriverProfileResponseDto,
  DriverListQueryDto,
} from '../dto/driver.dto';

type DriverWithRelations = DriverProfile & {
  user?: { fullName: string | null; phone: string | null; email: string | null } | null;
  vehicles?: DriverVehicle[];
  documents?: DriverDocument[];
};

const DRIVER_DETAIL_INCLUDE = {
  user: { select: { fullName: true, phone: true, email: true } },
  vehicles: true,
  documents: true,
} satisfies Prisma.DriverProfileInclude;

@Injectable()
export class DriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(dto: CreateDriverProfileDto): Promise<DriverProfileResponseDto> {
    const tenantId = this.requireTenant();

    const user = await this.prisma.user.findFirst({
      where: { id: dto.userId, tenantId },
    });
    if (!user) throw new NotFoundException(`User ${dto.userId} not found`);

    const profile = await this.prisma.driverProfile.create({
      data: {
        tenantId,
        userId: dto.userId,
        zoneId: dto.zoneId,
      },
    });
    return this.toDto(profile);
  }

  async findById(id: string): Promise<DriverProfileResponseDto> {
    const tenantId = this.requireTenant();
    const profile = await this.prisma.driverProfile.findFirst({
      where: { id, tenantId },
      include: DRIVER_DETAIL_INCLUDE,
    });
    if (!profile) throw new NotFoundException(`Driver profile ${id} not found`);
    return this.toDto(profile);
  }

  async findByUserId(userId: string): Promise<DriverProfileResponseDto> {
    const tenantId = this.requireTenant();
    const profile = await this.prisma.driverProfile.findFirst({
      where: { userId, tenantId },
      include: DRIVER_DETAIL_INCLUDE,
    });
    if (!profile) throw new NotFoundException('Driver profile not found');
    return this.toDto(profile);
  }

  async list(query: DriverListQueryDto): Promise<{ data: DriverProfileResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.DriverProfileWhereInput = {
      tenantId,
      ...(query.status && { status: query.status }),
      ...(query.availability && { availability: query.availability }),
    };

    const [profiles, total] = await Promise.all([
      this.prisma.driverProfile.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: DRIVER_DETAIL_INCLUDE,
      }),
      this.prisma.driverProfile.count({ where }),
    ]);

    return { data: profiles.map((p) => this.toDto(p)), total };
  }

  async updateProfile(id: string, dto: UpdateDriverProfileDto): Promise<DriverProfileResponseDto> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.driverProfile.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`Driver profile ${id} not found`);

    const data: Prisma.DriverProfileUpdateInput = {};
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.zoneId !== undefined) data.zone = { connect: { id: dto.zoneId } };

    if (dto.status === DriverStatus.APPROVED && !existing.onboardedAt) {
      data.onboardedAt = new Date();
    }

    const updated = await this.prisma.driverProfile.update({
      where: { id },
      data,
      include: DRIVER_DETAIL_INCLUDE,
    });
    return this.toDto(updated);
  }

  async updateLocation(driverId: string, dto: UpdateLocationDto): Promise<DriverProfileResponseDto> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.driverProfile.findFirst({
      where: { id: driverId, tenantId },
    });
    if (!existing) throw new NotFoundException(`Driver profile ${driverId} not found`);

    const updated = await this.prisma.driverProfile.update({
      where: { id: driverId },
      data: {
        currentLat: dto.latitude,
        currentLng: dto.longitude,
        lastLocationAt: new Date(),
      },
    });
    return this.toDto(updated);
  }

  async toggleAvailability(driverId: string, dto: ToggleAvailabilityDto): Promise<DriverProfileResponseDto> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.driverProfile.findFirst({
      where: { id: driverId, tenantId },
    });
    if (!existing) throw new NotFoundException(`Driver profile ${driverId} not found`);

    if (dto.availability === DriverAvailability.ONLINE && existing.status !== DriverStatus.APPROVED) {
      throw new BadRequestException('Only APPROVED drivers can go ONLINE');
    }

    const updated = await this.prisma.driverProfile.update({
      where: { id: driverId },
      data: { availability: dto.availability },
    });
    return this.toDto(updated);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(profile: DriverWithRelations): DriverProfileResponseDto {
    return {
      id: profile.id,
      tenantId: profile.tenantId,
      userId: profile.userId,
      status: profile.status,
      availability: profile.availability,
      currentLat: profile.currentLat ? Number(profile.currentLat) : null,
      currentLng: profile.currentLng ? Number(profile.currentLng) : null,
      lastLocationAt: profile.lastLocationAt?.toISOString() ?? null,
      zoneId: profile.zoneId,
      totalDeliveries: profile.totalDeliveries,
      averageRating: profile.averageRating ? Number(profile.averageRating) : null,
      totalRatings: profile.totalRatings,
      acceptanceRate: profile.acceptanceRate ? Number(profile.acceptanceRate) : null,
      completionRate: profile.completionRate ? Number(profile.completionRate) : null,
      onboardedAt: profile.onboardedAt?.toISOString() ?? null,
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
      user: profile.user
        ? {
            fullName: profile.user.fullName,
            phone: profile.user.phone,
            email: profile.user.email,
          }
        : undefined,
      vehicles: profile.vehicles?.map((v) => ({
        id: v.id,
        type: v.type,
        plateNumber: v.plateNumber,
        brand: v.brand,
        model: v.model,
        color: v.color,
        year: v.year,
        isActive: v.isActive,
      })),
      documents: profile.documents?.map((d) => ({
        id: d.id,
        type: d.type,
        status: d.status,
        fileUrl: d.fileUrl,
        reviewedBy: d.reviewedBy,
        reviewNote: d.reviewNote,
        expiresAt: d.expiresAt?.toISOString() ?? null,
        createdAt: d.createdAt.toISOString(),
      })),
    };
  }
}

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type { DriverShift } from '@prisma/client';
import { DriverAvailability } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { StartShiftDto, ShiftListQueryDto, ShiftResponseDto } from '../dto/shift.dto';

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async startShift(driverId: string, dto: StartShiftDto): Promise<ShiftResponseDto> {
    const tenantId = this.requireTenant();
    const driver = await this.prisma.driverProfile.findFirst({
      where: { id: driverId, tenantId },
    });
    if (!driver) throw new NotFoundException(`Driver profile ${driverId} not found`);

    if (driver.availability !== DriverAvailability.ONLINE) {
      throw new BadRequestException('Must be ONLINE to start a shift');
    }

    const activeShift = await this.prisma.driverShift.findFirst({
      where: { driverId, endedAt: null },
    });
    if (activeShift) throw new BadRequestException('Already in an active shift');

    const shift = await this.prisma.driverShift.create({
      data: {
        driverId,
        zoneId: dto.zoneId ?? driver.zoneId,
      },
    });
    return this.toDto(shift);
  }

  async endShift(driverId: string): Promise<ShiftResponseDto> {
    const tenantId = this.requireTenant();
    await this.ensureDriverExists(driverId, tenantId);

    const activeShift = await this.prisma.driverShift.findFirst({
      where: { driverId, endedAt: null },
    });
    if (!activeShift) throw new BadRequestException('No active shift to end');

    const shift = await this.prisma.driverShift.update({
      where: { id: activeShift.id },
      data: { endedAt: new Date() },
    });
    return this.toDto(shift);
  }

  async getActiveShift(driverId: string): Promise<ShiftResponseDto | null> {
    this.requireTenant();
    const shift = await this.prisma.driverShift.findFirst({
      where: { driverId, endedAt: null },
    });
    return shift ? this.toDto(shift) : null;
  }

  async listShifts(driverId: string, query: ShiftListQueryDto): Promise<{ data: ShiftResponseDto[]; total: number }> {
    this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const [shifts, total] = await Promise.all([
      this.prisma.driverShift.findMany({
        where: { driverId },
        skip,
        take: limit,
        orderBy: { startedAt: 'desc' },
      }),
      this.prisma.driverShift.count({ where: { driverId } }),
    ]);

    return { data: shifts.map((s) => this.toDto(s)), total };
  }

  private async ensureDriverExists(driverId: string, tenantId: string): Promise<void> {
    const driver = await this.prisma.driverProfile.findFirst({
      where: { id: driverId, tenantId },
    });
    if (!driver) throw new NotFoundException(`Driver profile ${driverId} not found`);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(shift: DriverShift): ShiftResponseDto {
    return {
      id: shift.id,
      driverId: shift.driverId,
      zoneId: shift.zoneId,
      startedAt: shift.startedAt.toISOString(),
      endedAt: shift.endedAt?.toISOString() ?? null,
      earnings: Number(shift.earnings),
      trips: shift.trips,
      createdAt: shift.createdAt.toISOString(),
    };
  }
}

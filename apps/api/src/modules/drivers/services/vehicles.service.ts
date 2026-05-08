import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import type { DriverVehicle, Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { CreateVehicleDto, UpdateVehicleDto, VehicleResponseDto } from '../dto/vehicle.dto';

@Injectable()
export class VehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(driverId: string, dto: CreateVehicleDto): Promise<VehicleResponseDto> {
    this.requireTenant();
    await this.ensureDriverExists(driverId);

    const vehicle = await this.prisma.driverVehicle.create({
      data: {
        driverId,
        type: dto.type,
        plateNumber: dto.plateNumber,
        brand: dto.brand,
        model: dto.model,
        color: dto.color,
        year: dto.year,
      },
    });
    return this.toDto(vehicle);
  }

  async update(driverId: string, vehicleId: string, dto: UpdateVehicleDto): Promise<VehicleResponseDto> {
    this.requireTenant();
    const existing = await this.prisma.driverVehicle.findFirst({
      where: { id: vehicleId, driverId },
    });
    if (!existing) throw new NotFoundException(`Vehicle ${vehicleId} not found`);

    const data: Prisma.DriverVehicleUpdateInput = {};
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.plateNumber !== undefined) data.plateNumber = dto.plateNumber;
    if (dto.brand !== undefined) data.brand = dto.brand;
    if (dto.model !== undefined) data.model = dto.model;
    if (dto.color !== undefined) data.color = dto.color;
    if (dto.year !== undefined) data.year = dto.year;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const updated = await this.prisma.driverVehicle.update({
      where: { id: vehicleId },
      data,
    });
    return this.toDto(updated);
  }

  async remove(driverId: string, vehicleId: string): Promise<void> {
    this.requireTenant();
    const existing = await this.prisma.driverVehicle.findFirst({
      where: { id: vehicleId, driverId },
    });
    if (!existing) throw new NotFoundException(`Vehicle ${vehicleId} not found`);
    await this.prisma.driverVehicle.delete({ where: { id: vehicleId } });
  }

  async listByDriver(driverId: string): Promise<VehicleResponseDto[]> {
    this.requireTenant();
    const vehicles = await this.prisma.driverVehicle.findMany({
      where: { driverId },
      orderBy: { createdAt: 'desc' },
    });
    return vehicles.map((v) => this.toDto(v));
  }

  private async ensureDriverExists(driverId: string): Promise<void> {
    const tenantId = this.requireTenant();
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

  private toDto(vehicle: DriverVehicle): VehicleResponseDto {
    return {
      id: vehicle.id,
      driverId: vehicle.driverId,
      type: vehicle.type,
      plateNumber: vehicle.plateNumber,
      brand: vehicle.brand,
      model: vehicle.model,
      color: vehicle.color,
      year: vehicle.year,
      isActive: vehicle.isActive,
      createdAt: vehicle.createdAt.toISOString(),
      updatedAt: vehicle.updatedAt.toISOString(),
    };
  }
}

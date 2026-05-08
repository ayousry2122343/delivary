import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import type { CustomerAddress } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  CreateAddressDto,
  UpdateAddressDto,
  AddressResponseDto,
} from '../dto/address.dto';

@Injectable()
export class AddressesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(userId: string, dto: CreateAddressDto): Promise<AddressResponseDto> {
    const tenantId = this.requireTenant();

    // If this address is set as default, unset any existing default
    if (dto.isDefault) {
      await this.prisma.customerAddress.updateMany({
        where: { tenantId, userId, isDefault: true, deletedAt: null },
        data: { isDefault: false },
      });
    }

    const address = await this.prisma.customerAddress.create({
      data: {
        tenantId,
        userId,
        label: dto.label ?? 'Home',
        addressEn: dto.addressEn,
        addressAr: dto.addressAr,
        landmark: dto.landmark,
        latitude: dto.latitude,
        longitude: dto.longitude,
        floor: dto.floor,
        apartment: dto.apartment,
        building: dto.building,
        street: dto.street,
        cityId: dto.cityId,
        isDefault: dto.isDefault ?? false,
      },
    });
    return this.toDto(address);
  }

  async listByUser(userId: string): Promise<AddressResponseDto[]> {
    const tenantId = this.requireTenant();
    const addresses = await this.prisma.customerAddress.findMany({
      where: { tenantId, userId, deletedAt: null },
      orderBy: { isDefault: 'desc' },
    });
    return addresses.map((a) => this.toDto(a));
  }

  async update(
    userId: string,
    addressId: string,
    dto: UpdateAddressDto,
  ): Promise<AddressResponseDto> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.customerAddress.findFirst({
      where: { id: addressId, tenantId, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Address ${addressId} not found`);

    // If setting as default, unset any existing default
    if (dto.isDefault) {
      await this.prisma.customerAddress.updateMany({
        where: { tenantId, userId, isDefault: true, deletedAt: null, id: { not: addressId } },
        data: { isDefault: false },
      });
    }

    const address = await this.prisma.customerAddress.update({
      where: { id: addressId },
      data: {
        ...(dto.label !== undefined && { label: dto.label }),
        ...(dto.addressEn !== undefined && { addressEn: dto.addressEn }),
        ...(dto.addressAr !== undefined && { addressAr: dto.addressAr }),
        ...(dto.landmark !== undefined && { landmark: dto.landmark }),
        ...(dto.latitude !== undefined && { latitude: dto.latitude }),
        ...(dto.longitude !== undefined && { longitude: dto.longitude }),
        ...(dto.floor !== undefined && { floor: dto.floor }),
        ...(dto.apartment !== undefined && { apartment: dto.apartment }),
        ...(dto.building !== undefined && { building: dto.building }),
        ...(dto.street !== undefined && { street: dto.street }),
        ...(dto.cityId !== undefined && { cityId: dto.cityId }),
        ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
      },
    });
    return this.toDto(address);
  }

  async softDelete(userId: string, addressId: string): Promise<void> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.customerAddress.findFirst({
      where: { id: addressId, tenantId, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Address ${addressId} not found`);
    await this.prisma.customerAddress.update({
      where: { id: addressId },
      data: { deletedAt: new Date() },
    });
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(address: CustomerAddress): AddressResponseDto {
    return {
      id: address.id,
      tenantId: address.tenantId,
      userId: address.userId,
      label: address.label,
      addressEn: address.addressEn,
      addressAr: address.addressAr,
      landmark: address.landmark,
      latitude: Number(address.latitude),
      longitude: Number(address.longitude),
      floor: address.floor,
      apartment: address.apartment,
      building: address.building,
      street: address.street,
      cityId: address.cityId,
      isDefault: address.isDefault,
      createdAt: address.createdAt.toISOString(),
      updatedAt: address.updatedAt.toISOString(),
    };
  }
}

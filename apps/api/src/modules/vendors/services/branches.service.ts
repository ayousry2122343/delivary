import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import type { VendorBranch } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  CreateBranchDto,
  UpdateBranchDto,
  BranchResponseDto,
  WorkingHoursResponseDto,
} from '../dto/branch.dto';

type BranchWithHours = VendorBranch & {
  workingHours: { id: string; day: string; openTime: string; closeTime: string; isClosed: boolean }[];
};

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(vendorId: string, dto: CreateBranchDto): Promise<BranchResponseDto> {
    const tenantId = this.requireTenant();
    await this.ensureVendorExists(vendorId, tenantId);

    const branch = await this.prisma.vendorBranch.create({
      data: {
        tenantId,
        vendorId,
        nameEn: dto.nameEn,
        nameAr: dto.nameAr,
        addressEn: dto.addressEn,
        addressAr: dto.addressAr,
        phone: dto.phone,
        latitude: dto.latitude,
        longitude: dto.longitude,
        deliveryZoneId: dto.deliveryZoneId,
        avgPrepTimeMins: dto.avgPrepTimeMins ?? 30,
        isDefault: dto.isDefault ?? false,
        ...(dto.workingHours && {
          workingHours: {
            createMany: {
              data: dto.workingHours.map((wh) => ({
                day: wh.day,
                openTime: wh.openTime,
                closeTime: wh.closeTime,
                isClosed: wh.isClosed ?? false,
              })),
            },
          },
        }),
      },
      include: { workingHours: true },
    });
    return this.toDto(branch as BranchWithHours);
  }

  async listByVendor(vendorId: string): Promise<BranchResponseDto[]> {
    const tenantId = this.requireTenant();
    await this.ensureVendorExists(vendorId, tenantId);

    const branches = await this.prisma.vendorBranch.findMany({
      where: { vendorId, tenantId, deletedAt: null },
      include: { workingHours: true },
      orderBy: { isDefault: 'desc' },
    });
    return branches.map((b) => this.toDto(b as BranchWithHours));
  }

  async findById(vendorId: string, branchId: string): Promise<BranchResponseDto> {
    const branch = await this.prisma.vendorBranch.findFirst({
      where: { id: branchId, vendorId, tenantId: this.requireTenant(), deletedAt: null },
      include: { workingHours: true },
    });
    if (!branch) throw new NotFoundException(`Branch ${branchId} not found`);
    return this.toDto(branch as BranchWithHours);
  }

  async update(vendorId: string, branchId: string, dto: UpdateBranchDto): Promise<BranchResponseDto> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.vendorBranch.findFirst({
      where: { id: branchId, vendorId, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Branch ${branchId} not found`);

    const branch = await this.prisma.vendorBranch.update({
      where: { id: branchId },
      data: {
        ...(dto.nameEn !== undefined && { nameEn: dto.nameEn }),
        ...(dto.nameAr !== undefined && { nameAr: dto.nameAr }),
        ...(dto.addressEn !== undefined && { addressEn: dto.addressEn }),
        ...(dto.addressAr !== undefined && { addressAr: dto.addressAr }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.latitude !== undefined && { latitude: dto.latitude }),
        ...(dto.longitude !== undefined && { longitude: dto.longitude }),
        ...(dto.deliveryZoneId !== undefined && { deliveryZoneId: dto.deliveryZoneId }),
        ...(dto.avgPrepTimeMins !== undefined && { avgPrepTimeMins: dto.avgPrepTimeMins }),
        ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
      },
      include: { workingHours: true },
    });
    return this.toDto(branch as BranchWithHours);
  }

  async setWorkingHours(
    vendorId: string,
    branchId: string,
    hours: { day: string; openTime: string; closeTime: string; isClosed?: boolean }[],
  ): Promise<WorkingHoursResponseDto[]> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.vendorBranch.findFirst({
      where: { id: branchId, vendorId, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Branch ${branchId} not found`);

    await this.prisma.vendorWorkingHours.deleteMany({ where: { branchId } });
    const created = await Promise.all(
      hours.map((h) =>
        this.prisma.vendorWorkingHours.create({
          data: {
            branchId,
            day: h.day as never,
            openTime: h.openTime,
            closeTime: h.closeTime,
            isClosed: h.isClosed ?? false,
          },
        }),
      ),
    );
    return created.map((wh) => ({
      id: wh.id,
      day: wh.day,
      openTime: wh.openTime,
      closeTime: wh.closeTime,
      isClosed: wh.isClosed,
    }));
  }

  /**
   * Resolve a vendor's default branch (falls back to any branch, default first).
   * Used by the self-service /vendors/me/hours routes where the caller has no branchId.
   */
  private async resolveDefaultBranch(vendorId: string, tenantId: string): Promise<BranchWithHours> {
    const branch = await this.prisma.vendorBranch.findFirst({
      where: { vendorId, tenantId, deletedAt: null },
      include: { workingHours: true },
      orderBy: { isDefault: 'desc' },
    });
    if (!branch) throw new NotFoundException(`Vendor ${vendorId} has no branch`);
    return branch as BranchWithHours;
  }

  async getDefaultBranchHours(vendorId: string): Promise<WorkingHoursResponseDto[]> {
    const branch = await this.resolveDefaultBranch(vendorId, this.requireTenant());
    return branch.workingHours.map((wh) => ({
      id: wh.id,
      day: wh.day,
      openTime: wh.openTime,
      closeTime: wh.closeTime,
      isClosed: wh.isClosed,
    }));
  }

  async setDefaultBranchHours(
    vendorId: string,
    hours: { day: string; openTime: string; closeTime: string; isClosed?: boolean }[],
  ): Promise<WorkingHoursResponseDto[]> {
    const branch = await this.resolveDefaultBranch(vendorId, this.requireTenant());
    return this.setWorkingHours(vendorId, branch.id, hours);
  }

  async softDelete(vendorId: string, branchId: string): Promise<void> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.vendorBranch.findFirst({
      where: { id: branchId, vendorId, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Branch ${branchId} not found`);
    await this.prisma.vendorBranch.update({ where: { id: branchId }, data: { deletedAt: new Date() } });
  }

  private async ensureVendorExists(vendorId: string, tenantId: string): Promise<void> {
    const vendor = await this.prisma.vendor.findFirst({
      where: { id: vendorId, tenantId, deletedAt: null },
    });
    if (!vendor) throw new NotFoundException(`Vendor ${vendorId} not found`);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(branch: BranchWithHours): BranchResponseDto {
    return {
      id: branch.id,
      vendorId: branch.vendorId,
      nameEn: branch.nameEn,
      nameAr: branch.nameAr,
      addressEn: branch.addressEn,
      addressAr: branch.addressAr,
      phone: branch.phone,
      status: branch.status,
      latitude: Number(branch.latitude),
      longitude: Number(branch.longitude),
      deliveryZoneId: branch.deliveryZoneId,
      avgPrepTimeMins: branch.avgPrepTimeMins,
      isDefault: branch.isDefault,
      workingHours: branch.workingHours.map((wh) => ({
        id: wh.id,
        day: wh.day,
        openTime: wh.openTime,
        closeTime: wh.closeTime,
        isClosed: wh.isClosed,
      })),
      createdAt: branch.createdAt.toISOString(),
    };
  }
}

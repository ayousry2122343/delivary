import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import type { Prisma, Vendor } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  CreateVendorDto,
  UpdateVendorDto,
  VendorResponseDto,
  VendorListQueryDto,
} from '../dto/vendor.dto';

@Injectable()
export class VendorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(dto: CreateVendorDto): Promise<VendorResponseDto> {
    const tenantId = this.requireTenant();
    const slug = this.slugify(dto.nameEn);

    const existing = await this.prisma.vendor.findUnique({
      where: { tenantId_slug: { tenantId, slug } },
    });
    if (existing) throw new ConflictException(`Vendor slug "${slug}" already exists`);

    const vendor = await this.prisma.vendor.create({
      data: {
        tenantId,
        nameEn: dto.nameEn,
        nameAr: dto.nameAr,
        slug,
        type: dto.type ?? 'RESTAURANT',
        descriptionEn: dto.descriptionEn,
        descriptionAr: dto.descriptionAr,
        logoUrl: dto.logoUrl,
        coverUrl: dto.coverUrl,
        commissionPct: dto.commissionPct ?? 0,
        isHalal: dto.isHalal ?? false,
        contactPhone: dto.contactPhone,
        contactEmail: dto.contactEmail,
        ownerId: dto.ownerId,
      },
    });
    return this.toDto(vendor);
  }

  async findById(id: string): Promise<VendorResponseDto> {
    const vendor = await this.prisma.vendor.findFirst({
      where: { id, tenantId: this.requireTenant(), deletedAt: null },
    });
    if (!vendor) throw new NotFoundException(`Vendor ${id} not found`);
    return this.toDto(vendor);
  }

  /** Resolve the vendor owned by the authenticated user (self-service /vendors/me). */
  async findByOwner(ownerId: string): Promise<VendorResponseDto> {
    const vendor = await this.prisma.vendor.findFirst({
      where: { ownerId, tenantId: this.requireTenant(), deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
    if (!vendor) throw new NotFoundException('No vendor found for the current user');
    return this.toDto(vendor);
  }

  async list(query: VendorListQueryDto): Promise<{ data: VendorResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.VendorWhereInput = {
      tenantId,
      deletedAt: null,
      ...(query.status && { status: query.status }),
      ...(query.type && { type: query.type }),
      ...(query.search && {
        OR: [
          { nameEn: { contains: query.search, mode: 'insensitive' as const } },
          { nameAr: { contains: query.search, mode: 'insensitive' as const } },
        ],
      }),
    };

    const [vendors, total] = await Promise.all([
      this.prisma.vendor.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
      this.prisma.vendor.count({ where }),
    ]);

    return { data: vendors.map((v) => this.toDto(v)), total };
  }

  async update(id: string, dto: UpdateVendorDto): Promise<VendorResponseDto> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.vendor.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Vendor ${id} not found`);

    const data: Prisma.VendorUpdateInput = {};
    if (dto.nameEn !== undefined) data.nameEn = dto.nameEn;
    if (dto.nameAr !== undefined) data.nameAr = dto.nameAr;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.descriptionEn !== undefined) data.descriptionEn = dto.descriptionEn;
    if (dto.descriptionAr !== undefined) data.descriptionAr = dto.descriptionAr;
    if (dto.logoUrl !== undefined) data.logoUrl = dto.logoUrl;
    if (dto.coverUrl !== undefined) data.coverUrl = dto.coverUrl;
    if (dto.commissionPct !== undefined) data.commissionPct = dto.commissionPct;
    if (dto.isHalal !== undefined) data.isHalal = dto.isHalal;
    if (dto.isFeatured !== undefined) data.isFeatured = dto.isFeatured;
    if (dto.contactPhone !== undefined) data.contactPhone = dto.contactPhone;
    if (dto.contactEmail !== undefined) data.contactEmail = dto.contactEmail;

    const vendor = await this.prisma.vendor.update({ where: { id }, data });
    return this.toDto(vendor);
  }

  async softDelete(id: string): Promise<void> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.vendor.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Vendor ${id} not found`);
    await this.prisma.vendor.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }

  private toDto(vendor: Vendor): VendorResponseDto {
    return {
      id: vendor.id,
      tenantId: vendor.tenantId,
      nameEn: vendor.nameEn,
      nameAr: vendor.nameAr,
      slug: vendor.slug,
      type: vendor.type,
      status: vendor.status,
      descriptionEn: vendor.descriptionEn,
      descriptionAr: vendor.descriptionAr,
      logoUrl: vendor.logoUrl,
      coverUrl: vendor.coverUrl,
      commissionPct: Number(vendor.commissionPct),
      isHalal: vendor.isHalal,
      isFeatured: vendor.isFeatured,
      avgRating: Number(vendor.avgRating),
      totalRatings: vendor.totalRatings,
      contactPhone: vendor.contactPhone,
      contactEmail: vendor.contactEmail,
      ownerId: vendor.ownerId,
      createdAt: vendor.createdAt.toISOString(),
    };
  }
}

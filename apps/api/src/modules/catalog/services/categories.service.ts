import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import type { Category } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  CategoryResponseDto,
} from '../dto/category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(dto: CreateCategoryDto): Promise<CategoryResponseDto> {
    const tenantId = this.requireTenant();

    const vendor = await this.prisma.vendor.findFirst({
      where: { id: dto.vendorId, tenantId, deletedAt: null },
    });
    if (!vendor) throw new NotFoundException(`Vendor ${dto.vendorId} not found`);

    if (dto.parentId) {
      const parent = await this.prisma.category.findFirst({
        where: { id: dto.parentId, tenantId, deletedAt: null },
      });
      if (!parent) throw new NotFoundException(`Parent category ${dto.parentId} not found`);
    }

    const category = await this.prisma.category.create({
      data: {
        tenantId,
        vendorId: dto.vendorId,
        parentId: dto.parentId,
        nameEn: dto.nameEn,
        nameAr: dto.nameAr,
        descriptionEn: dto.descriptionEn,
        descriptionAr: dto.descriptionAr,
        imageUrl: dto.imageUrl,
        sortOrder: dto.sortOrder ?? 0,
      },
      include: { _count: { select: { products: true } } },
    });
    return this.toDto(category);
  }

  async listByVendor(vendorId: string): Promise<CategoryResponseDto[]> {
    const tenantId = this.requireTenant();
    const categories = await this.prisma.category.findMany({
      where: { tenantId, vendorId, deletedAt: null },
      include: { _count: { select: { products: true } } },
      orderBy: { sortOrder: 'asc' },
    });
    return categories.map((c) => this.toDto(c));
  }

  async findById(id: string): Promise<CategoryResponseDto> {
    const category = await this.prisma.category.findFirst({
      where: { id, tenantId: this.requireTenant(), deletedAt: null },
      include: { _count: { select: { products: true } } },
    });
    if (!category) throw new NotFoundException(`Category ${id} not found`);
    return this.toDto(category);
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryResponseDto> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.category.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Category ${id} not found`);

    const category = await this.prisma.category.update({
      where: { id },
      data: {
        ...(dto.nameEn !== undefined && { nameEn: dto.nameEn }),
        ...(dto.nameAr !== undefined && { nameAr: dto.nameAr }),
        ...(dto.descriptionEn !== undefined && { descriptionEn: dto.descriptionEn }),
        ...(dto.descriptionAr !== undefined && { descriptionAr: dto.descriptionAr }),
        ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      },
      include: { _count: { select: { products: true } } },
    });
    return this.toDto(category);
  }

  async softDelete(id: string): Promise<void> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.category.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Category ${id} not found`);
    await this.prisma.category.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(
    category: Category & { _count: { products: number } },
  ): CategoryResponseDto {
    return {
      id: category.id,
      tenantId: category.tenantId,
      vendorId: category.vendorId,
      parentId: category.parentId,
      nameEn: category.nameEn,
      nameAr: category.nameAr,
      descriptionEn: category.descriptionEn,
      descriptionAr: category.descriptionAr,
      imageUrl: category.imageUrl,
      sortOrder: category.sortOrder,
      isActive: category.isActive,
      productCount: category._count.products,
      createdAt: category.createdAt.toISOString(),
    };
  }
}

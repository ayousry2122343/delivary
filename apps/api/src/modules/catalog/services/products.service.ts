import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  CreateProductDto,
  UpdateProductDto,
  ProductResponseDto,
  ProductListQueryDto,
  ToggleAvailabilityDto,
  ModifierGroupResponseDto,
  ModifierResponseDto,
} from '../dto/product.dto';

const PRODUCT_INCLUDE = {
  images: { orderBy: { sortOrder: 'asc' as const } },
  modifierGroups: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      modifiers: { orderBy: { sortOrder: 'asc' as const } },
    },
  },
} satisfies Prisma.ProductInclude;

type ProductWithRelations = Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>;

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(dto: CreateProductDto): Promise<ProductResponseDto> {
    const tenantId = this.requireTenant();

    const vendor = await this.prisma.vendor.findFirst({
      where: { id: dto.vendorId, tenantId, deletedAt: null },
    });
    if (!vendor) throw new NotFoundException(`Vendor ${dto.vendorId} not found`);

    const category = await this.prisma.category.findFirst({
      where: { id: dto.categoryId, tenantId, deletedAt: null },
    });
    if (!category) throw new NotFoundException(`Category ${dto.categoryId} not found`);

    const product = await this.prisma.product.create({
      data: {
        tenantId,
        vendorId: dto.vendorId,
        categoryId: dto.categoryId,
        nameEn: dto.nameEn,
        nameAr: dto.nameAr,
        descriptionEn: dto.descriptionEn,
        descriptionAr: dto.descriptionAr,
        sku: dto.sku,
        basePrice: dto.basePrice,
        salePrice: dto.salePrice,
        currency: dto.currency ?? 'EGP',
        prepTimeMins: dto.prepTimeMins,
        calories: dto.calories,
        isHalal: dto.isHalal ?? false,
        maxQtyPerOrder: dto.maxQtyPerOrder,
        ...(dto.modifierGroups && {
          modifierGroups: {
            create: dto.modifierGroups.map((mg) => ({
              nameEn: mg.nameEn,
              nameAr: mg.nameAr,
              minSelections: mg.minSelections ?? 0,
              maxSelections: mg.maxSelections ?? 1,
              isRequired: mg.isRequired ?? false,
              sortOrder: mg.sortOrder ?? 0,
              ...(mg.modifiers && {
                modifiers: {
                  create: mg.modifiers.map((m) => ({
                    nameEn: m.nameEn,
                    nameAr: m.nameAr,
                    priceAdjustment: m.priceAdjustment ?? 0,
                    calories: m.calories,
                    isDefault: m.isDefault ?? false,
                    sortOrder: m.sortOrder ?? 0,
                  })),
                },
              }),
            })),
          },
        }),
      },
      include: PRODUCT_INCLUDE,
    });
    return this.toDto(product);
  }

  async findById(id: string): Promise<ProductResponseDto> {
    const product = await this.prisma.product.findFirst({
      where: { id, tenantId: this.requireTenant(), deletedAt: null },
      include: PRODUCT_INCLUDE,
    });
    if (!product) throw new NotFoundException(`Product ${id} not found`);
    return this.toDto(product);
  }

  async list(query: ProductListQueryDto): Promise<{ data: ProductResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ProductWhereInput = {
      tenantId,
      deletedAt: null,
      ...(query.vendorId && { vendorId: query.vendorId }),
      ...(query.categoryId && { categoryId: query.categoryId }),
      ...(query.status && { status: query.status }),
      ...(query.search && {
        OR: [
          { nameEn: { contains: query.search, mode: 'insensitive' as const } },
          { nameAr: { contains: query.search, mode: 'insensitive' as const } },
        ],
      }),
    };

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: PRODUCT_INCLUDE,
        skip,
        take: limit,
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.product.count({ where }),
    ]);

    return { data: products.map((p) => this.toDto(p)), total };
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductResponseDto> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.product.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Product ${id} not found`);

    const product = await this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.nameEn !== undefined && { nameEn: dto.nameEn }),
        ...(dto.nameAr !== undefined && { nameAr: dto.nameAr }),
        ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
        ...(dto.descriptionEn !== undefined && { descriptionEn: dto.descriptionEn }),
        ...(dto.descriptionAr !== undefined && { descriptionAr: dto.descriptionAr }),
        ...(dto.sku !== undefined && { sku: dto.sku }),
        ...(dto.basePrice !== undefined && { basePrice: dto.basePrice }),
        ...(dto.salePrice !== undefined && { salePrice: dto.salePrice }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.prepTimeMins !== undefined && { prepTimeMins: dto.prepTimeMins }),
        ...(dto.calories !== undefined && { calories: dto.calories }),
        ...(dto.isHalal !== undefined && { isHalal: dto.isHalal }),
        ...(dto.isFeatured !== undefined && { isFeatured: dto.isFeatured }),
        ...(dto.maxQtyPerOrder !== undefined && { maxQtyPerOrder: dto.maxQtyPerOrder }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      },
      include: PRODUCT_INCLUDE,
    });
    return this.toDto(product);
  }

  async softDelete(id: string): Promise<void> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.product.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException(`Product ${id} not found`);
    await this.prisma.product.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async toggleAvailability(productId: string, dto: ToggleAvailabilityDto): Promise<void> {
    const tenantId = this.requireTenant();
    const product = await this.prisma.product.findFirst({
      where: { id: productId, tenantId, deletedAt: null },
    });
    if (!product) throw new NotFoundException(`Product ${productId} not found`);

    await this.prisma.productAvailability.upsert({
      where: { productId_branchId: { productId, branchId: dto.branchId } },
      create: {
        productId,
        branchId: dto.branchId,
        isAvailable: dto.isAvailable,
        stockQty: dto.stockQty,
      },
      update: {
        isAvailable: dto.isAvailable,
        ...(dto.stockQty !== undefined && { stockQty: dto.stockQty }),
      },
    });
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(product: ProductWithRelations): ProductResponseDto {
    return {
      id: product.id,
      tenantId: product.tenantId,
      vendorId: product.vendorId,
      categoryId: product.categoryId,
      nameEn: product.nameEn,
      nameAr: product.nameAr,
      descriptionEn: product.descriptionEn,
      descriptionAr: product.descriptionAr,
      sku: product.sku,
      basePrice: Number(product.basePrice),
      salePrice: product.salePrice ? Number(product.salePrice) : null,
      currency: product.currency,
      status: product.status,
      sortOrder: product.sortOrder,
      prepTimeMins: product.prepTimeMins,
      calories: product.calories,
      isHalal: product.isHalal,
      isFeatured: product.isFeatured,
      maxQtyPerOrder: product.maxQtyPerOrder,
      images: product.images.map((img) => ({
        id: img.id,
        url: img.url,
        isPrimary: img.isPrimary,
        sortOrder: img.sortOrder,
      })),
      modifierGroups: product.modifierGroups.map((mg): ModifierGroupResponseDto => ({
        id: mg.id,
        nameEn: mg.nameEn,
        nameAr: mg.nameAr,
        minSelections: mg.minSelections,
        maxSelections: mg.maxSelections,
        isRequired: mg.isRequired,
        sortOrder: mg.sortOrder,
        modifiers: mg.modifiers.map((m): ModifierResponseDto => ({
          id: m.id,
          nameEn: m.nameEn,
          nameAr: m.nameAr,
          priceAdjustment: Number(m.priceAdjustment),
          calories: m.calories,
          isDefault: m.isDefault,
          isAvailable: m.isAvailable,
          sortOrder: m.sortOrder,
        })),
      })),
      createdAt: product.createdAt.toISOString(),
    };
  }
}

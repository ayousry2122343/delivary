import { Injectable, ForbiddenException } from '@nestjs/common';
import { Prisma, VendorStatus, ProductStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { SearchQueryDto, SearchSortBy, SearchType, PopularQueryDto } from './dto/search.dto';

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async search(query: SearchQueryDto) {
    const type = query.type ?? SearchType.ALL;

    if (type === SearchType.VENDORS) {
      return { vendors: await this.searchVendors(query) };
    }
    if (type === SearchType.PRODUCTS) {
      return { products: await this.searchProducts(query) };
    }

    const [vendors, products] = await Promise.all([
      this.searchVendors(query),
      this.searchProducts(query),
    ]);
    return { vendors, products };
  }

  async searchVendors(query: SearchQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const nameFilter: Prisma.VendorWhereInput[] = [
      { nameEn: { contains: query.q, mode: 'insensitive' } },
      { nameAr: { contains: query.q, mode: 'insensitive' } },
      { slug: { contains: query.q, mode: 'insensitive' } },
    ];

    const where: Prisma.VendorWhereInput = {
      tenantId,
      status: VendorStatus.ACTIVE,
      deletedAt: null,
      OR: nameFilter,
      ...(query.vendorType && { type: query.vendorType }),
      ...(query.isHalal !== undefined && { isHalal: query.isHalal }),
      ...(query.minRating !== undefined && { avgRating: { gte: query.minRating } }),
    };

    let orderBy: Prisma.VendorOrderByWithRelationInput;
    if (query.sortBy === SearchSortBy.RATING) {
      orderBy = { avgRating: 'desc' };
    } else {
      orderBy = { isFeatured: 'desc' };
    }

    const [data, total] = await Promise.all([
      this.prisma.vendor.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          slug: true,
          type: true,
          logoUrl: true,
          coverUrl: true,
          isHalal: true,
          isFeatured: true,
          avgRating: true,
          totalRatings: true,
        },
      }),
      this.prisma.vendor.count({ where }),
    ]);

    return {
      data: data.map((v) => ({
        ...v,
        avgRating: Number(v.avgRating),
      })),
      total,
    };
  }

  async searchProducts(query: SearchQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const nameFilter: Prisma.ProductWhereInput[] = [
      { nameEn: { contains: query.q, mode: 'insensitive' } },
      { nameAr: { contains: query.q, mode: 'insensitive' } },
      { descriptionEn: { contains: query.q, mode: 'insensitive' } },
      { descriptionAr: { contains: query.q, mode: 'insensitive' } },
    ];

    const where: Prisma.ProductWhereInput = {
      tenantId,
      status: ProductStatus.ACTIVE,
      deletedAt: null,
      OR: nameFilter,
      ...(query.minPrice !== undefined && { basePrice: { gte: query.minPrice } }),
      ...(query.maxPrice !== undefined && {
        basePrice: {
          ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
          lte: query.maxPrice,
        },
      }),
    };

    let orderBy: Prisma.ProductOrderByWithRelationInput;
    switch (query.sortBy) {
      case SearchSortBy.PRICE_ASC:
        orderBy = { basePrice: 'asc' };
        break;
      case SearchSortBy.PRICE_DESC:
        orderBy = { basePrice: 'desc' };
        break;
      default:
        orderBy = { isFeatured: 'desc' };
        break;
    }

    const [data, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          descriptionEn: true,
          descriptionAr: true,
          basePrice: true,
          salePrice: true,
          currency: true,
          isHalal: true,
          isFeatured: true,
          vendorId: true,
          categoryId: true,
          category: { select: { id: true, nameEn: true, nameAr: true } },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: data.map((p) => ({
        ...p,
        basePrice: Number(p.basePrice),
        salePrice: p.salePrice ? Number(p.salePrice) : null,
      })),
      total,
    };
  }

  async popular(query: PopularQueryDto) {
    const tenantId = this.requireTenant();
    const limit = query.limit ?? 10;

    const [topRated, featured] = await Promise.all([
      this.prisma.vendor.findMany({
        where: { tenantId, status: VendorStatus.ACTIVE, deletedAt: null },
        orderBy: { avgRating: 'desc' },
        take: limit,
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          slug: true,
          type: true,
          logoUrl: true,
          coverUrl: true,
          isHalal: true,
          isFeatured: true,
          avgRating: true,
          totalRatings: true,
        },
      }),
      this.prisma.vendor.findMany({
        where: { tenantId, status: VendorStatus.ACTIVE, isFeatured: true, deletedAt: null },
        orderBy: { avgRating: 'desc' },
        take: limit,
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          slug: true,
          type: true,
          logoUrl: true,
          coverUrl: true,
          isHalal: true,
          isFeatured: true,
          avgRating: true,
          totalRatings: true,
        },
      }),
    ]);

    const mapVendor = (v: (typeof topRated)[number]) => ({
      ...v,
      avgRating: Number(v.avgRating),
    });

    return {
      topRated: topRated.map(mapVendor),
      featured: featured.map(mapVendor),
    };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import type { CustomerFavorite } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { CreateFavoriteDto, FavoriteResponseDto } from '../dto/favorite.dto';

@Injectable()
export class FavoritesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(userId: string, dto: CreateFavoriteDto): Promise<FavoriteResponseDto> {
    const tenantId = this.requireTenant();

    if (!dto.vendorId && !dto.productId) {
      throw new BadRequestException('Either vendorId or productId must be provided');
    }

    // Check for existing favorite (unique constraints)
    if (dto.vendorId) {
      const existing = await this.prisma.customerFavorite.findUnique({
        where: { userId_vendorId: { userId, vendorId: dto.vendorId } },
      });
      if (existing) throw new ConflictException('Vendor already in favorites');
    }

    if (dto.productId) {
      const existing = await this.prisma.customerFavorite.findUnique({
        where: { userId_productId: { userId, productId: dto.productId } },
      });
      if (existing) throw new ConflictException('Product already in favorites');
    }

    const favorite = await this.prisma.customerFavorite.create({
      data: {
        tenantId,
        userId,
        vendorId: dto.vendorId,
        productId: dto.productId,
      },
    });
    return this.toDto(favorite);
  }

  async listByUser(userId: string): Promise<FavoriteResponseDto[]> {
    const tenantId = this.requireTenant();
    const favorites = await this.prisma.customerFavorite.findMany({
      where: { tenantId, userId },
      orderBy: { createdAt: 'desc' },
    });
    return favorites.map((f) => this.toDto(f));
  }

  async remove(userId: string, favoriteId: string): Promise<void> {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.customerFavorite.findFirst({
      where: { id: favoriteId, tenantId, userId },
    });
    if (!existing) throw new NotFoundException(`Favorite ${favoriteId} not found`);
    await this.prisma.customerFavorite.delete({ where: { id: favoriteId } });
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(favorite: CustomerFavorite): FavoriteResponseDto {
    return {
      id: favorite.id,
      tenantId: favorite.tenantId,
      userId: favorite.userId,
      vendorId: favorite.vendorId,
      productId: favorite.productId,
      createdAt: favorite.createdAt.toISOString(),
    };
  }
}

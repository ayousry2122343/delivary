import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma, AdjustmentType } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  StockItemResponseDto,
  AdjustmentResponseDto,
} from '../dto/inventory.dto';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async getStock(
    branchId: string,
    productId?: string,
    page = 1,
    limit = 20,
  ): Promise<{ data: StockItemResponseDto[]; total: number }> {
    const where: Prisma.ProductAvailabilityWhereInput = {
      branchId,
      ...(productId && { productId }),
    };
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.productAvailability.findMany({
        where,
        skip,
        take: limit,
        include: { product: { select: { nameEn: true, nameAr: true } } },
      }),
      this.prisma.productAvailability.count({ where }),
    ]);

    return {
      data: items.map((i) => this.toStockDto(i)),
      total,
    };
  }

  async getStockByProduct(
    branchId: string,
    productId: string,
  ): Promise<StockItemResponseDto> {
    const item = await this.prisma.productAvailability.findUnique({
      where: { productId_branchId: { productId, branchId } },
      include: { product: { select: { nameEn: true, nameAr: true } } },
    });
    if (!item) throw new NotFoundException('Product availability not found');
    return this.toStockDto(item);
  }

  async receiveStock(
    branchId: string,
    productId: string,
    quantity: number,
    performedBy: string,
  ): Promise<StockItemResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const pa = await tx.productAvailability.findUnique({
        where: { productId_branchId: { productId, branchId } },
        include: { product: { select: { nameEn: true, nameAr: true } } },
      });
      if (!pa) throw new NotFoundException('Product availability not found');

      const before = pa.stockQty ?? 0;
      const after = before + quantity;

      await tx.productAvailability.update({
        where: { id: pa.id },
        data: { stockQty: after, isAvailable: after > 0 },
      });

      const tenantId = this.requireTenant();
      await tx.inventoryAdjustment.create({
        data: {
          tenantId,
          productAvailabilityId: pa.id,
          type: AdjustmentType.RECEIVE,
          quantityChange: quantity,
          quantityBefore: before,
          quantityAfter: after,
          performedBy,
        },
      });

      return this.toStockDto({ ...pa, stockQty: after });
    });
  }

  async writeOff(
    branchId: string,
    productId: string,
    quantity: number,
    reason: string,
    performedBy: string,
  ): Promise<StockItemResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const pa = await tx.productAvailability.findUnique({
        where: { productId_branchId: { productId, branchId } },
        include: { product: { select: { nameEn: true, nameAr: true } } },
      });
      if (!pa) throw new NotFoundException('Product availability not found');

      const before = pa.stockQty ?? 0;
      if (quantity > before) {
        throw new BadRequestException(`Cannot write off ${quantity}, only ${before} in stock`);
      }
      const after = before - quantity;

      await tx.productAvailability.update({
        where: { id: pa.id },
        data: { stockQty: after, isAvailable: after > 0 },
      });

      const tenantId = this.requireTenant();
      await tx.inventoryAdjustment.create({
        data: {
          tenantId,
          productAvailabilityId: pa.id,
          type: AdjustmentType.WRITE_OFF,
          quantityChange: -quantity,
          quantityBefore: before,
          quantityAfter: after,
          reason,
          performedBy,
        },
      });

      return this.toStockDto({ ...pa, stockQty: after });
    });
  }

  async reserveStock(
    branchId: string,
    items: { productId: string; qty: number }[],
    orderId?: string,
  ): Promise<void> {
    const tenantId = this.requireTenant();

    await this.prisma.$transaction(async (tx) => {
      for (const item of items) {
        const pa = await tx.productAvailability.findUnique({
          where: { productId_branchId: { productId: item.productId, branchId } },
        });
        if (!pa) throw new NotFoundException(`Availability not found for product ${item.productId}`);

        const available = (pa.stockQty ?? 0) - (pa.reservedQty ?? 0);
        if (available < item.qty) {
          throw new BadRequestException(
            `Insufficient stock for product ${item.productId}: available=${available}, requested=${item.qty}`,
          );
        }

        const newReserved = (pa.reservedQty ?? 0) + item.qty;
        await tx.productAvailability.update({
          where: { id: pa.id },
          data: { reservedQty: newReserved },
        });

        await tx.inventoryAdjustment.create({
          data: {
            tenantId,
            productAvailabilityId: pa.id,
            type: AdjustmentType.RESERVATION,
            quantityChange: -item.qty,
            quantityBefore: (pa.stockQty ?? 0) - (pa.reservedQty ?? 0),
            quantityAfter: (pa.stockQty ?? 0) - newReserved,
            referenceId: orderId,
          },
        });
      }
    });
  }

  async releaseStock(
    branchId: string,
    items: { productId: string; qty: number }[],
    orderId?: string,
  ): Promise<void> {
    const tenantId = this.requireTenant();

    await this.prisma.$transaction(async (tx) => {
      for (const item of items) {
        const pa = await tx.productAvailability.findUnique({
          where: { productId_branchId: { productId: item.productId, branchId } },
        });
        if (!pa) continue;

        const newReserved = Math.max(0, (pa.reservedQty ?? 0) - item.qty);
        await tx.productAvailability.update({
          where: { id: pa.id },
          data: { reservedQty: newReserved },
        });

        await tx.inventoryAdjustment.create({
          data: {
            tenantId,
            productAvailabilityId: pa.id,
            type: AdjustmentType.RELEASE,
            quantityChange: item.qty,
            quantityBefore: (pa.stockQty ?? 0) - (pa.reservedQty ?? 0),
            quantityAfter: (pa.stockQty ?? 0) - newReserved,
            referenceId: orderId,
          },
        });
      }
    });
  }

  async auditStock(
    branchId: string,
    productId: string,
    actualQty: number,
    performedBy: string,
  ): Promise<StockItemResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const pa = await tx.productAvailability.findUnique({
        where: { productId_branchId: { productId, branchId } },
        include: { product: { select: { nameEn: true, nameAr: true } } },
      });
      if (!pa) throw new NotFoundException('Product availability not found');

      const before = pa.stockQty ?? 0;
      const diff = actualQty - before;

      await tx.productAvailability.update({
        where: { id: pa.id },
        data: {
          stockQty: actualQty,
          reservedQty: 0,
          lastAuditedAt: new Date(),
          isAvailable: actualQty > 0,
        },
      });

      const tenantId = this.requireTenant();
      await tx.inventoryAdjustment.create({
        data: {
          tenantId,
          productAvailabilityId: pa.id,
          type: AdjustmentType.AUDIT_CORRECTION,
          quantityChange: diff,
          quantityBefore: before,
          quantityAfter: actualQty,
          performedBy,
          reason: `Audit correction: physical count = ${actualQty}`,
        },
      });

      return this.toStockDto({
        ...pa,
        stockQty: actualQty,
        reservedQty: 0,
        lastAuditedAt: new Date(),
      });
    });
  }

  async getLowStockItems(branchId: string): Promise<StockItemResponseDto[]> {
    const items = await this.prisma.productAvailability.findMany({
      where: {
        branchId,
        lowStockThreshold: { not: null },
      },
      include: { product: { select: { nameEn: true, nameAr: true } } },
    });

    return items
      .filter((i) => {
        const available = (i.stockQty ?? 0) - (i.reservedQty ?? 0);
        return i.lowStockThreshold !== null && available <= i.lowStockThreshold;
      })
      .map((i) => this.toStockDto(i));
  }

  async getAdjustments(
    query: {
      branchId?: string;
      productId?: string;
      type?: AdjustmentType;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: AdjustmentResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const dateFilter: Prisma.DateTimeFilter | undefined =
      query.from || query.to
        ? {
            ...(query.from && { gte: new Date(query.from) }),
            ...(query.to && { lte: new Date(query.to) }),
          }
        : undefined;

    const where: Prisma.InventoryAdjustmentWhereInput = {
      tenantId,
      ...(query.type && { type: query.type }),
      ...(dateFilter && { createdAt: dateFilter }),
      ...(query.branchId || query.productId
        ? {
            productAvailability: {
              ...(query.branchId && { branchId: query.branchId }),
              ...(query.productId && { productId: query.productId }),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.inventoryAdjustment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.inventoryAdjustment.count({ where }),
    ]);

    return {
      data: items.map((i) => ({
        id: i.id,
        type: i.type,
        quantityChange: i.quantityChange,
        quantityBefore: i.quantityBefore,
        quantityAfter: i.quantityAfter,
        reason: i.reason,
        referenceId: i.referenceId,
        performedBy: i.performedBy,
        createdAt: i.createdAt.toISOString(),
      })),
      total,
    };
  }

  @Cron('0 8 * * *')
  async lowStockDigest(): Promise<void> {
    this.logger.log('Running low-stock digest cron');

    const branches = await this.prisma.vendorBranch.findMany({
      where: { isExpressEnabled: true, deletedAt: null },
      select: { id: true, tenantId: true, vendorId: true, nameEn: true },
    });

    for (const branch of branches) {
      const lowItems = await this.getLowStockItemsInternal(branch.id);
      if (lowItems.length === 0) continue;

      const vendor = await this.prisma.vendor.findUnique({
        where: { id: branch.vendorId },
        select: { ownerId: true },
      });
      if (!vendor?.ownerId) continue;

      await this.prisma.notification.create({
        data: {
          tenantId: branch.tenantId,
          userId: vendor.ownerId,
          type: 'SYSTEM',
          titleEn: `Low Stock Alert: ${branch.nameEn}`,
          titleAr: `تنبيه مخزون منخفض: ${branch.nameEn}`,
          bodyEn: `${lowItems.length} item(s) below threshold`,
          bodyAr: `${lowItems.length} منتج(ات) أقل من الحد الأدنى`,
          dataJson: { branchId: branch.id, lowStockCount: lowItems.length },
        },
      });
    }
  }

  private async getLowStockItemsInternal(branchId: string) {
    const items = await this.prisma.productAvailability.findMany({
      where: { branchId, lowStockThreshold: { not: null } },
    });
    return items.filter((i) => {
      const available = (i.stockQty ?? 0) - (i.reservedQty ?? 0);
      return i.lowStockThreshold !== null && available <= i.lowStockThreshold;
    });
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toStockDto(item: {
    id: string;
    productId: string;
    branchId: string;
    stockQty: number | null;
    reservedQty?: number | null;
    lowStockThreshold?: number | null;
    lastAuditedAt?: Date | null;
    product?: { nameEn: string; nameAr: string };
  }): StockItemResponseDto {
    const stockQty = item.stockQty ?? 0;
    const reservedQty = item.reservedQty ?? 0;
    const available = stockQty - reservedQty;
    const threshold = item.lowStockThreshold ?? null;

    return {
      productAvailabilityId: item.id,
      productId: item.productId,
      productNameEn: item.product?.nameEn ?? '',
      productNameAr: item.product?.nameAr ?? '',
      branchId: item.branchId,
      stockQty,
      reservedQty,
      availableQty: available,
      lowStockThreshold: threshold,
      isLowStock: threshold !== null && available <= threshold,
      lastAuditedAt: item.lastAuditedAt?.toISOString() ?? null,
    };
  }
}

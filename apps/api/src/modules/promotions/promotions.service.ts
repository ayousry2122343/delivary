import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PromotionStatus } from '@prisma/client';
import type { Promotion } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import {
  CreatePromotionDto,
  UpdatePromotionDto,
  PromotionListQueryDto,
} from './dto/promotion.dto';

@Injectable()
export class PromotionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(dto: CreatePromotionDto) {
    const tenantId = this.requireTenant();

    const promotion = await this.prisma.promotion.create({
      data: {
        tenantId,
        code: dto.code.toUpperCase(),
        type: dto.type,
        discountValue: dto.discountValue,
        minOrderValue: dto.minOrderValue ?? 0,
        maxDiscount: dto.maxDiscount,
        maxUsageTotal: dto.maxUsageTotal,
        maxUsagePerUser: dto.maxUsagePerUser ?? 1,
        vendorId: dto.vendorId,
        startsAt: new Date(dto.startsAt),
        expiresAt: new Date(dto.expiresAt),
        descriptionEn: dto.descriptionEn,
        descriptionAr: dto.descriptionAr,
      },
    });

    return this.toDto(promotion);
  }

  async update(id: string, dto: UpdatePromotionDto) {
    const tenantId = this.requireTenant();

    const existing = await this.prisma.promotion.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Promotion not found');

    const promotion = await this.prisma.promotion.update({
      where: { id },
      data: {
        ...(dto.type !== undefined && { type: dto.type }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.discountValue !== undefined && { discountValue: dto.discountValue }),
        ...(dto.minOrderValue !== undefined && { minOrderValue: dto.minOrderValue }),
        ...(dto.maxDiscount !== undefined && { maxDiscount: dto.maxDiscount }),
        ...(dto.maxUsageTotal !== undefined && { maxUsageTotal: dto.maxUsageTotal }),
        ...(dto.maxUsagePerUser !== undefined && { maxUsagePerUser: dto.maxUsagePerUser }),
        ...(dto.vendorId !== undefined && { vendorId: dto.vendorId }),
        ...(dto.startsAt !== undefined && { startsAt: new Date(dto.startsAt) }),
        ...(dto.expiresAt !== undefined && { expiresAt: new Date(dto.expiresAt) }),
        ...(dto.descriptionEn !== undefined && { descriptionEn: dto.descriptionEn }),
        ...(dto.descriptionAr !== undefined && { descriptionAr: dto.descriptionAr }),
      },
    });

    return this.toDto(promotion);
  }

  async findAll(query: PromotionListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where = {
      tenantId,
      ...(query.status && { status: query.status }),
      ...(query.vendorId && { vendorId: query.vendorId }),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.promotion.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.promotion.count({ where }),
    ]);

    return { data: rows.map((r) => this.toDto(r)), total };
  }

  async findById(id: string) {
    const tenantId = this.requireTenant();

    const promotion = await this.prisma.promotion.findFirst({
      where: { id, tenantId },
    });
    if (!promotion) throw new NotFoundException('Promotion not found');

    return this.toDto(promotion);
  }

  async validateCouponForOrder(code: string, userId: string, orderId: string) {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId, userId },
      select: { total: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    return this.validateCoupon(code, userId, Number(order.total));
  }

  async validateCoupon(code: string, userId: string, orderTotal: number) {
    const tenantId = this.requireTenant();
    const now = new Date();

    const promotion = await this.prisma.promotion.findUnique({
      where: { tenantId_code: { tenantId, code: code.toUpperCase() } },
    });

    if (!promotion) return { valid: false, reason: 'Coupon not found' };
    if (promotion.status !== PromotionStatus.ACTIVE)
      return { valid: false, reason: 'Coupon is not active' };
    if (now < promotion.startsAt)
      return { valid: false, reason: 'Coupon has not started yet' };
    if (now > promotion.expiresAt)
      return { valid: false, reason: 'Coupon has expired' };
    if (promotion.maxUsageTotal && promotion.usageCount >= promotion.maxUsageTotal)
      return { valid: false, reason: 'Coupon usage limit reached' };
    if (orderTotal < Number(promotion.minOrderValue))
      return { valid: false, reason: 'Order total below minimum' };

    const userUsageCount = await this.prisma.couponUsage.count({
      where: { promotionId: promotion.id, userId },
    });
    if (userUsageCount >= promotion.maxUsagePerUser)
      return { valid: false, reason: 'You have already used this coupon' };

    const discount = this.calculateDiscount(promotion, orderTotal);

    return {
      valid: true,
      promotion: this.toDto(promotion),
      discount,
    };
  }

  async applyCoupon(promotionId: string, userId: string, orderId: string, discount: number) {
    await this.prisma.$transaction([
      this.prisma.couponUsage.create({
        data: { promotionId, userId, orderId, discount },
      }),
      this.prisma.promotion.update({
        where: { id: promotionId },
        data: { usageCount: { increment: 1 } },
      }),
    ]);
  }

  private calculateDiscount(promotion: Promotion, orderTotal: number): number {
    let discount: number;

    switch (promotion.type) {
      case 'PERCENTAGE':
        discount = orderTotal * (Number(promotion.discountValue) / 100);
        break;
      case 'FIXED_AMOUNT':
        discount = Number(promotion.discountValue);
        break;
      case 'FREE_DELIVERY':
        discount = 0;
        break;
      case 'BOGO':
        discount = orderTotal / 2;
        break;
      default:
        discount = 0;
    }

    if (promotion.maxDiscount) {
      discount = Math.min(discount, Number(promotion.maxDiscount));
    }

    return Math.min(discount, orderTotal);
  }

  private toDto(p: Promotion) {
    return {
      id: p.id,
      tenantId: p.tenantId,
      code: p.code,
      type: p.type,
      status: p.status,
      descriptionEn: p.descriptionEn,
      descriptionAr: p.descriptionAr,
      discountValue: Number(p.discountValue),
      minOrderValue: Number(p.minOrderValue),
      maxDiscount: p.maxDiscount ? Number(p.maxDiscount) : null,
      maxUsageTotal: p.maxUsageTotal,
      maxUsagePerUser: p.maxUsagePerUser,
      usageCount: p.usageCount,
      vendorId: p.vendorId,
      startsAt: p.startsAt.toISOString(),
      expiresAt: p.expiresAt.toISOString(),
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}

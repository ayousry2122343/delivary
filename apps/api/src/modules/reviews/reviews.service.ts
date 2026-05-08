import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import {
  CreateReviewDto,
  ReviewListQueryDto,
  AdminReviewQueryDto,
} from './dto/review.dto';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(userId: string, dto: CreateReviewDto) {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, tenantId },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.userId !== userId) throw new ForbiddenException('Not your order');
    if (order.status !== 'DELIVERED') {
      throw new BadRequestException('Can only review delivered orders');
    }

    const existing = await this.prisma.review.findUnique({
      where: { orderId: dto.orderId },
    });
    if (existing) throw new ConflictException('Order already reviewed');

    const ratings = [dto.foodRating];
    if (dto.packagingRating != null) ratings.push(dto.packagingRating);
    if (dto.deliveryRating != null) ratings.push(dto.deliveryRating);
    const overallRating = ratings.reduce((a, b) => a + b, 0) / ratings.length;

    const [review] = await this.prisma.$transaction([
      this.prisma.review.create({
        data: {
          tenantId,
          orderId: dto.orderId,
          userId,
          vendorId: dto.vendorId,
          driverId: order.driverId,
          foodRating: dto.foodRating,
          packagingRating: dto.packagingRating,
          deliveryRating: dto.deliveryRating,
          overallRating: new Prisma.Decimal(overallRating.toFixed(2)),
          comment: dto.comment,
        },
        include: { user: { select: { fullName: true } } },
      }),
      this.prisma.$executeRaw`
        UPDATE vendors
        SET "avgRating" = (
          SELECT COALESCE(AVG("overallRating"), 0)
          FROM reviews
          WHERE "vendorId" = ${dto.vendorId} AND "tenantId" = ${tenantId}
        ),
        "totalRatings" = (
          SELECT COUNT(*)::int
          FROM reviews
          WHERE "vendorId" = ${dto.vendorId} AND "tenantId" = ${tenantId}
        ),
        "updatedAt" = NOW()
        WHERE id = ${dto.vendorId}
      `,
    ]);

    return this.toDto(review);
  }

  async findByVendor(vendorId: string, query: ReviewListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.ReviewWhereInput = {
      tenantId,
      vendorId,
      isVisible: true,
      ...(query.minRating != null && {
        overallRating: { gte: query.minRating },
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        include: { user: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.review.count({ where }),
    ]);

    return { data: data.map((r) => this.toDto(r)), total };
  }

  async findAll(query: AdminReviewQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.ReviewWhereInput = {
      tenantId,
      ...(query.vendorId && { vendorId: query.vendorId }),
      ...(query.userId && { userId: query.userId }),
      ...(query.isVisible != null && { isVisible: query.isVisible }),
    };

    const [data, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        include: { user: { select: { fullName: true } }, vendor: { select: { nameEn: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.review.count({ where }),
    ]);

    return { data: data.map((r) => this.toDto(r)), total };
  }

  async findById(id: string) {
    const tenantId = this.requireTenant();
    const review = await this.prisma.review.findFirst({
      where: { id, tenantId },
      include: { user: { select: { fullName: true } }, vendor: { select: { nameEn: true } } },
    });
    if (!review) throw new NotFoundException('Review not found');
    return this.toDto(review);
  }

  async vendorReply(reviewId: string, vendorOwnerId: string, reply: string) {
    const tenantId = this.requireTenant();
    const review = await this.prisma.review.findFirst({
      where: { id: reviewId, tenantId },
      include: { vendor: { select: { ownerId: true } } },
    });
    if (!review) throw new NotFoundException('Review not found');
    if (review.vendor.ownerId !== vendorOwnerId) {
      throw new ForbiddenException('Not the vendor owner');
    }

    const updated = await this.prisma.review.update({
      where: { id: reviewId },
      data: { vendorReply: reply, repliedAt: new Date() },
      include: { user: { select: { fullName: true } } },
    });
    return this.toDto(updated);
  }

  async toggleVisibility(id: string) {
    const tenantId = this.requireTenant();
    const review = await this.prisma.review.findFirst({
      where: { id, tenantId },
    });
    if (!review) throw new NotFoundException('Review not found');

    const updated = await this.prisma.review.update({
      where: { id },
      data: { isVisible: !review.isVisible },
      include: { user: { select: { fullName: true } } },
    });
    return this.toDto(updated);
  }

  async getVendorStats(vendorId: string) {
    const tenantId = this.requireTenant();

    const vendor = await this.prisma.vendor.findFirst({
      where: { id: vendorId, tenantId },
      select: { avgRating: true, totalRatings: true },
    });
    if (!vendor) throw new NotFoundException('Vendor not found');

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const counts = await this.prisma.review.groupBy({
      by: ['foodRating'],
      where: { tenantId, vendorId, isVisible: true },
      _count: true,
    });
    for (const row of counts) {
      distribution[row.foodRating] = row._count;
    }

    return {
      avgRating: Number(vendor.avgRating),
      totalRatings: vendor.totalRatings,
      distribution,
    };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(review: Record<string, unknown>) {
    return {
      id: review.id,
      tenantId: review.tenantId,
      orderId: review.orderId,
      userId: review.userId,
      vendorId: review.vendorId,
      driverId: review.driverId,
      foodRating: review.foodRating,
      packagingRating: review.packagingRating,
      deliveryRating: review.deliveryRating,
      overallRating: Number(review.overallRating),
      comment: review.comment,
      vendorReply: review.vendorReply,
      repliedAt: review.repliedAt,
      isVisible: review.isVisible,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
      ...(review.user != null && { user: review.user }),
      ...(review.vendor != null && { vendor: review.vendor }),
    };
  }
}

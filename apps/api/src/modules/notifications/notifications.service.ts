import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import {
  CreateNotificationDto,
  BulkNotificationDto,
  NotificationListQueryDto,
} from './dto/notification.dto';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(dto: CreateNotificationDto) {
    const tenantId = this.requireTenant();

    return this.prisma.notification.create({
      data: {
        tenantId,
        userId: dto.userId,
        type: dto.type,
        titleEn: dto.titleEn,
        titleAr: dto.titleAr,
        bodyEn: dto.bodyEn,
        bodyAr: dto.bodyAr,
        dataJson: (dto.dataJson ?? {}) as Prisma.InputJsonValue,
      },
    });
  }

  async createBulk(dto: BulkNotificationDto) {
    const tenantId = this.requireTenant();

    const data = dto.userIds.map((userId) => ({
      tenantId,
      userId,
      type: dto.type,
      titleEn: dto.titleEn,
      titleAr: dto.titleAr,
      bodyEn: dto.bodyEn,
      bodyAr: dto.bodyAr,
      dataJson: (dto.dataJson ?? {}) as Prisma.InputJsonValue,
    }));

    const result = await this.prisma.notification.createMany({ data });
    return { count: result.count };
  }

  async findByUser(userId: string, query: NotificationListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.NotificationWhereInput = { tenantId, userId };
    if (query.isRead !== undefined) where.isRead = query.isRead;
    if (query.type) where.type = query.type;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return { data, total };
  }

  async markAsRead(id: string, userId: string) {
    const tenantId = this.requireTenant();

    const notification = await this.prisma.notification.findFirst({
      where: { id, tenantId, userId },
    });
    if (!notification) throw new NotFoundException('Notification not found');

    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async markAllAsRead(userId: string) {
    const tenantId = this.requireTenant();

    const result = await this.prisma.notification.updateMany({
      where: { tenantId, userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    return { count: result.count };
  }

  async getUnreadCount(userId: string) {
    const tenantId = this.requireTenant();

    const count = await this.prisma.notification.count({
      where: { tenantId, userId, isRead: false },
    });

    return { count };
  }

  async delete(id: string, userId: string) {
    const tenantId = this.requireTenant();

    const notification = await this.prisma.notification.findFirst({
      where: { id, tenantId, userId },
    });
    if (!notification) throw new NotFoundException('Notification not found');

    await this.prisma.notification.delete({ where: { id } });
    return { success: true };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}

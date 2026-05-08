import { Injectable, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { SlaReportResponseDto, LateOrderResponseDto } from '../dto/batch-dispatch.dto';

@Injectable()
export class ExpressSlaService {
  private readonly logger = new Logger(ExpressSlaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async setDeadline(orderId: string): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { branch: { select: { expressDeliveryMins: true } } },
    });
    if (!order) throw new NotFoundException(`Order ${orderId} not found`);
    if (!order.isExpress) return;

    const mins = order.branch?.expressDeliveryMins ?? 30;
    const deadline = new Date(Date.now() + mins * 60 * 1000);

    await this.prisma.order.update({
      where: { id: orderId },
      data: { expressDeadlineAt: deadline },
    });
  }

  async checkSla(orderId: string): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });
    if (!order || !order.isExpress || !order.expressDeadlineAt) return;

    const deliveredAt = order.deliveredAt ?? new Date();
    const isOnTime = deliveredAt <= order.expressDeadlineAt;

    await this.prisma.order.update({
      where: { id: orderId },
      data: { isExpressOnTime: isOnTime },
    });

    if (!isOnTime) {
      this.logger.warn(`Express SLA breach for order ${order.orderNumber}`);

      const admins = await this.prisma.user.findMany({
        where: { tenantId: order.tenantId, role: 'TENANT_ADMIN' },
        select: { id: true },
      });

      for (const admin of admins) {
        try {
          await this.prisma.notification.create({
            data: {
              tenantId: order.tenantId,
              userId: admin.id,
              type: 'SYSTEM',
              titleEn: `Express SLA Breach: ${order.orderNumber}`,
              titleAr: `تجاوز SLA: ${order.orderNumber}`,
              bodyEn: `Order ${order.orderNumber} was delivered late`,
              bodyAr: `تم تسليم الطلب ${order.orderNumber} متأخراً`,
              dataJson: { orderId: order.id },
            },
          });
        } catch (e) {
          this.logger.error(`Failed to notify admin ${admin.id} about SLA breach: ${e}`);
        }
      }
    }
  }

  async getSlaReport(
    from: string,
    to: string,
  ): Promise<SlaReportResponseDto> {
    const tenantId = this.requireTenant();

    const where: Prisma.OrderWhereInput = {
      tenantId,
      isExpress: true,
      isExpressOnTime: { not: null },
      deliveredAt: { gte: new Date(from), lte: new Date(to) },
    };

    const [total, onTime] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.count({ where: { ...where, isExpressOnTime: true } }),
    ]);

    const late = total - onTime;
    const complianceRate = total > 0 ? Math.round((onTime / total) * 10000) / 100 : 100;

    return { totalExpress: total, onTime, late, complianceRate };
  }

  async getLateOrders(
    from: string,
    to: string,
    page = 1,
    limit = 20,
  ): Promise<{ data: LateOrderResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {
      tenantId,
      isExpress: true,
      isExpressOnTime: false,
      deliveredAt: { gte: new Date(from), lte: new Date(to) },
    };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { deliveredAt: 'desc' },
        select: {
          id: true,
          orderNumber: true,
          branchId: true,
          expressDeadlineAt: true,
          deliveredAt: true,
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data: orders.map((o) => {
        const deadline = o.expressDeadlineAt!;
        const delivered = o.deliveredAt!;
        const lateByMs = delivered.getTime() - deadline.getTime();
        return {
          orderId: o.id,
          orderNumber: o.orderNumber,
          branchId: o.branchId,
          expressDeadlineAt: deadline.toISOString(),
          deliveredAt: delivered.toISOString(),
          lateByMins: Math.round(lateByMs / 60000),
        };
      }),
      total,
    };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}

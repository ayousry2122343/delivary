import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { OrderStatus } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { RejectOrderRxDto, PendingRxOrderQueryDto } from '../dto/pharmacy-order.dto';

@Injectable()
export class PharmacyOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async listPendingVerification(
    vendorIds: string[],
    query: PendingRxOrderQueryDto,
  ) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.OrderWhereInput = {
      tenantId,
      vendorId: { in: vendorIds },
      status: OrderStatus.PENDING_RX_VERIFICATION,
    };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          items: true,
          prescriptions: {
            include: {
              prescription: {
                include: { images: { orderBy: { sortOrder: 'asc' } } },
              },
            },
          },
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return { data: orders, total };
  }

  async approveOrderRx(orderId: string, pharmacistId: string) {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId, status: OrderStatus.PENDING_RX_VERIFICATION },
      include: {
        items: { include: { product: { select: { controlledSubstanceSchedule: true } } } },
      },
    });
    if (!order) throw new NotFoundException(`Order ${orderId} not found or not pending Rx verification`);

    const hasControlled = order.items.some(
      (item) => item.product.controlledSubstanceSchedule !== 'NONE',
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.ACCEPTED, acceptedAt: new Date() },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: OrderStatus.PENDING_RX_VERIFICATION,
          toStatus: OrderStatus.ACCEPTED,
          changedBy: pharmacistId,
          note: 'Prescription verified by pharmacist',
        },
      });

      if (hasControlled) {
        const tenantId = this.tenantCtx.getTenantId();
        const performedBy = this.tenantCtx.getUserId();
        await tx.auditLog.create({
          data: {
            tenantId,
            entityType: 'Order',
            entityId: orderId,
            action: 'UPDATE',
            performedBy,
          },
        });
      }

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      });
    });

    return updated;
  }

  async rejectOrderRx(orderId: string, pharmacistId: string, dto: RejectOrderRxDto) {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId, status: OrderStatus.PENDING_RX_VERIFICATION },
      include: {
        items: { include: { product: { select: { controlledSubstanceSchedule: true } } } },
      },
    });
    if (!order) throw new NotFoundException(`Order ${orderId} not found or not pending Rx verification`);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelledBy: pharmacistId,
          cancelReason: dto.reason,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: OrderStatus.PENDING_RX_VERIFICATION,
          toStatus: OrderStatus.CANCELLED,
          changedBy: pharmacistId,
          note: `Rx rejected: ${dto.reason}`,
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      });
    });

    const hasControlled = order.items.some(
      (item) => item.product.controlledSubstanceSchedule !== 'NONE',
    );
    if (hasControlled) {
      this.prisma.logAudit('Order', 'UPDATE', orderId);
    }

    return updated;
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}

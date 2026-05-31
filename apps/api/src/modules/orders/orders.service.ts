import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type { Order, OrderItem, OrderStatusHistory } from '@prisma/client';
import { Prisma, OrderStatus, PaymentMethod } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { PrescriptionsService } from '../pharmacy/services/prescriptions.service';
import { QuickCommerceHooksService } from '../quick-commerce/services/quick-commerce-hooks.service';
import { ExpressConfigService } from '../quick-commerce/services/express-config.service';
import {
  CreateOrderDto,
  UpdateOrderStatusDto,
  OrderListQueryDto,
  OrderResponseDto,
  OrderItemResponseDto,
  OrderStatusHistoryResponseDto,
} from './dto/order.dto';

const VALID_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['ACCEPTED', 'CANCELLED'],
  PENDING_RX_VERIFICATION: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['PICKED_UP'],
  PICKED_UP: ['ON_THE_WAY'],
  ON_THE_WAY: ['DELIVERED'],
  DELIVERED: ['REFUNDED'],
};

const TAX_RATES: Record<string, number> = {
  EGP: 0.14,
  SAR: 0.15,
  AED: 0.05,
};

type OrderWithRelations = Order & {
  items: OrderItem[];
  statusHistory: OrderStatusHistory[];
  user?: { fullName: string | null; phone: string | null } | null;
  vendor?: { nameEn: string; nameAr: string } | null;
};

// Enriched includes for admin list/detail: customer (user) + vendor names.
// The Order model has no `driver` relation in Prisma (only a scalar driverId),
// so driver names are resolved separately and injected via toDto's driverName arg.
const ADMIN_ORDER_INCLUDE = {
  items: true,
  statusHistory: { orderBy: { createdAt: 'asc' as const } },
  user: { select: { fullName: true, phone: true } },
  vendor: { select: { nameEn: true, nameAr: true } },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
    private readonly prescriptionsService: PrescriptionsService,
    private readonly qcHooks: QuickCommerceHooksService,
    private readonly expressConfig: ExpressConfigService,
  ) {}

  async createFromCart(
    userId: string,
    dto: CreateOrderDto,
  ): Promise<OrderResponseDto> {
    const tenantId = this.requireTenant();

    const cart = await this.prisma.cart.findFirst({
      where: { id: dto.cartId, tenantId, userId },
      include: {
        items: {
          include: {
            product: {
              select: {
                nameEn: true,
                nameAr: true,
                prescriptionRequired: true,
                controlledSubstanceSchedule: true,
              },
            },
          },
        },
        vendor: { select: { id: true } },
        branch: { select: { id: true, deliveryZoneId: true } },
      },
    });
    if (!cart) throw new NotFoundException('Cart not found');
    if (cart.items.length === 0) throw new BadRequestException('Cart is empty');

    const needsRx = cart.items.some(
      (item) =>
        item.product.prescriptionRequired ||
        item.product.controlledSubstanceSchedule !== 'NONE',
    );

    if (needsRx) {
      if (!dto.prescriptionId) {
        throw new BadRequestException(
          'A prescription ID is required for orders containing prescription-required products',
        );
      }
      await this.prescriptionsService.validateForOrder(dto.prescriptionId, tenantId);
    }

    const orderNumber = `ORD-${Date.now()}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;

    const subtotal = cart.items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * item.quantity,
      0,
    );

    let deliveryFee = 0;
    if (cart.branch?.deliveryZoneId) {
      const zone = await this.prisma.deliveryZone.findUnique({
        where: { id: cart.branch.deliveryZoneId },
        select: { baseDeliveryFee: true, surgeMultiplier: true },
      });
      if (zone) {
        deliveryFee = Number(zone.baseDeliveryFee) * Number(zone.surgeMultiplier);
      }
    }

    let expressSurcharge = 0;
    if (dto.isExpress) {
      const address = dto.addressId
        ? await this.prisma.customerAddress.findUnique({
            where: { id: dto.addressId },
            select: { latitude: true, longitude: true },
          })
        : null;

      if (!address) throw new BadRequestException('Address required for express orders');
      if (!cart.branchId) throw new BadRequestException('Branch required for express orders');

      const eligibility = await this.expressConfig.checkExpressEligibility(
        cart.branchId,
        Number(address.latitude),
        Number(address.longitude),
      );

      if (!eligibility.eligible) {
        throw new BadRequestException(eligibility.reason ?? 'Express delivery not available');
      }
      expressSurcharge = eligibility.surcharge ?? 0;
      deliveryFee += expressSurcharge;
    }

    const currency = 'EGP'; // default; could be derived from tenant/vendor
    const taxRate = TAX_RATES[currency] ?? 0;
    const discount = 0;
    const tax = +(subtotal * taxRate).toFixed(2);
    const total = +(subtotal + deliveryFee - discount + tax).toFixed(2);

    const cartItemsForHooks = cart.items.map((i) => ({ productId: i.productId, qty: i.quantity }));

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          tenantId,
          orderNumber,
          userId,
          vendorId: cart.vendorId,
          branchId: cart.branchId,
          addressId: dto.addressId ?? null,
          status: needsRx ? OrderStatus.PENDING_RX_VERIFICATION : OrderStatus.PENDING,
          paymentMethod: dto.paymentMethod ?? PaymentMethod.COD,
          subtotal,
          deliveryFee,
          discount,
          tax,
          total,
          currency,
          specialNotes: dto.specialNotes ?? cart.specialNotes ?? null,
          scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : cart.scheduledAt ?? null,
          isExpress: dto.isExpress ?? false,
          expressSurcharge: dto.isExpress ? expressSurcharge : null,
        },
      });

      await tx.orderItem.createMany({
        data: cart.items.map((item) => ({
          orderId: created.id,
          productId: item.productId,
          variantId: item.variantId,
          nameEn: item.product.nameEn,
          nameAr: item.product.nameAr,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: Number(item.unitPrice) * item.quantity,
          specialNotes: item.specialNotes,
          modifiersJson: (item.modifiersJson ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        })),
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: created.id,
          fromStatus: null,
          toStatus: needsRx ? OrderStatus.PENDING_RX_VERIFICATION : OrderStatus.PENDING,
          changedBy: userId,
        },
      });

      if (needsRx && dto.prescriptionId) {
        await tx.orderPrescription.create({
          data: { orderId: created.id, prescriptionId: dto.prescriptionId },
        });
      }

      await tx.cart.delete({ where: { id: cart.id } });

      return tx.order.findUniqueOrThrow({
        where: { id: created.id },
        include: { items: true, statusHistory: true },
      });
    });

    if (dto.isExpress && order.branchId) {
      const branch = await this.prisma.vendorBranch.findUnique({
        where: { id: order.branchId },
        select: { deliveryZoneId: true },
      });
      if (branch?.deliveryZoneId) {
        await this.qcHooks.onExpressOrderCreated(
          order.id, order.branchId, cartItemsForHooks, branch.deliveryZoneId, tenantId,
        ).catch(() => {});
      }
    }

    return this.toDto(order);
  }

  async findById(id: string, userId?: string): Promise<OrderResponseDto> {
    const tenantId = this.requireTenant();
    const where: Prisma.OrderWhereInput = { id, tenantId };
    if (userId) where.userId = userId;

    const order = await this.prisma.order.findFirst({
      where,
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        vendor: { select: { nameEn: true, nameAr: true } },
      },
    });
    if (!order) throw new NotFoundException(`Order ${id} not found`);
    return this.toDto(order);
  }

  async findByIdForAdmin(id: string, tenantId?: string): Promise<OrderResponseDto> {
    const scopedTenantId = tenantId ?? this.requireTenant();
    const order = await this.prisma.order.findFirst({
      where: { id, tenantId: scopedTenantId },
      include: ADMIN_ORDER_INCLUDE,
    });
    if (!order) throw new NotFoundException(`Order ${id} not found`);

    const driverName = await this.resolveDriverName(order.driverId);
    return this.toDto(order, driverName);
  }

  // Resolves a driver's display name from the order's scalar driverId.
  // Returns undefined when no driver is assigned (driver card stays empty),
  // or a string|null when assigned (DriverProfile.user.fullName).
  private async resolveDriverName(
    driverId: string | null,
  ): Promise<string | null | undefined> {
    if (!driverId) return undefined;
    const profile = await this.prisma.driverProfile.findUnique({
      where: { id: driverId },
      select: { user: { select: { fullName: true } } },
    });
    return profile?.user.fullName ?? null;
  }

  private async resolveDriverNames(
    driverIds: (string | null)[],
  ): Promise<Map<string, string | null>> {
    const ids = [...new Set(driverIds.filter((d): d is string => !!d))];
    if (ids.length === 0) return new Map();
    const profiles = await this.prisma.driverProfile.findMany({
      where: { id: { in: ids } },
      select: { id: true, user: { select: { fullName: true } } },
    });
    return new Map(profiles.map((p) => [p.id, p.user.fullName]));
  }

  async listByUser(
    userId: string,
    query: OrderListQueryDto,
  ): Promise<{ data: OrderResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {
      tenantId,
      userId,
      ...(query.status && { status: query.status }),
    };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          vendor: { select: { nameEn: true, nameAr: true } },
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return { data: orders.map((o) => this.toDto(o)), total };
  }

  async listByVendor(
    vendorIds: string[],
    query: OrderListQueryDto,
  ): Promise<{ data: OrderResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {
      tenantId,
      vendorId: { in: vendorIds },
      ...(query.status && { status: query.status }),
    };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      }),
      this.prisma.order.count({ where }),
    ]);

    return { data: orders.map((o) => this.toDto(o)), total };
  }

  async listAll(
    query: OrderListQueryDto,
  ): Promise<{ data: OrderResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const search = query.search?.trim();
    const where: Prisma.OrderWhereInput = {
      tenantId,
      ...(query.status && { status: query.status }),
      ...(query.vendorId && { vendorId: query.vendorId }),
      ...(search && {
        OR: [
          { orderNumber: { contains: search, mode: 'insensitive' } },
          { user: { fullName: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: ADMIN_ORDER_INCLUDE,
      }),
      this.prisma.order.count({ where }),
    ]);

    const driverNames = await this.resolveDriverNames(orders.map((o) => o.driverId));

    return {
      data: orders.map((o) =>
        this.toDto(o, o.driverId ? driverNames.get(o.driverId) ?? null : undefined),
      ),
      total,
    };
  }

  async updateStatus(
    id: string,
    dto: UpdateOrderStatusDto,
    changedBy: string,
    isAdmin: boolean,
  ): Promise<OrderResponseDto> {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id, tenantId },
    });
    if (!order) throw new NotFoundException(`Order ${id} not found`);

    if (!isAdmin) {
      const allowed = VALID_TRANSITIONS[order.status] ?? [];
      if (!allowed.includes(dto.status)) {
        throw new BadRequestException(
          `Cannot transition from ${order.status} to ${dto.status}`,
        );
      }
    }

    const timestampField = this.getTimestampField(dto.status);
    const data: Prisma.OrderUpdateInput = {
      status: dto.status,
      ...(timestampField && { [timestampField]: new Date() }),
      ...(dto.status === 'CANCELLED' && {
        cancelledAt: new Date(),
        cancelledBy: changedBy,
        cancelReason: dto.note ?? null,
      }),
    };

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data });

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          fromStatus: order.status,
          toStatus: dto.status,
          changedBy,
          note: dto.note ?? null,
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id },
        include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      });
    });

    if (updated.isExpress) {
      if (dto.status === 'ACCEPTED') {
        await this.qcHooks.onOrderAccepted(id).catch(() => {});
      }
      if (dto.status === 'DELIVERED') {
        await this.qcHooks.onOrderDelivered(id).catch(() => {});
      }
      if (dto.status === 'CANCELLED' && updated.branchId) {
        const items = await this.prisma.orderItem.findMany({
          where: { orderId: id },
          select: { productId: true, quantity: true },
        });
        await this.qcHooks.onOrderCancelled(
          id, updated.branchId, items.map((i) => ({ productId: i.productId, qty: i.quantity })),
        ).catch(() => {});
      }
    }

    return this.toDto(updated);
  }

  async cancelOrder(
    id: string,
    userId: string,
  ): Promise<OrderResponseDto> {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id, tenantId, userId },
    });
    if (!order) throw new NotFoundException(`Order ${id} not found`);

    if (
      order.status !== 'PENDING' &&
      order.status !== 'PENDING_RX_VERIFICATION' &&
      order.status !== 'ACCEPTED'
    ) {
      throw new BadRequestException(
        `Cannot cancel order in ${order.status} status`,
      );
    }

    return this.updateStatus(
      id,
      { status: OrderStatus.CANCELLED, note: 'Cancelled by customer' },
      userId,
      false,
    );
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private getTimestampField(status: OrderStatus): string | null {
    const map: Record<string, string> = {
      ACCEPTED: 'acceptedAt',
      READY: 'preparedAt',
      PICKED_UP: 'pickedUpAt',
      DELIVERED: 'deliveredAt',
      CANCELLED: 'cancelledAt',
    };
    return map[status] ?? null;
  }

  private toDto(
    order: OrderWithRelations,
    driverName?: string | null,
  ): OrderResponseDto {
    return {
      id: order.id,
      tenantId: order.tenantId,
      orderNumber: order.orderNumber,
      userId: order.userId,
      vendorId: order.vendorId,
      branchId: order.branchId,
      addressId: order.addressId,
      status: order.status,
      paymentMethod: order.paymentMethod,
      subtotal: Number(order.subtotal),
      deliveryFee: Number(order.deliveryFee),
      discount: Number(order.discount),
      tax: Number(order.tax),
      total: Number(order.total),
      currency: order.currency,
      specialNotes: order.specialNotes,
      scheduledAt: order.scheduledAt?.toISOString() ?? null,
      acceptedAt: order.acceptedAt?.toISOString() ?? null,
      preparedAt: order.preparedAt?.toISOString() ?? null,
      pickedUpAt: order.pickedUpAt?.toISOString() ?? null,
      deliveredAt: order.deliveredAt?.toISOString() ?? null,
      cancelledAt: order.cancelledAt?.toISOString() ?? null,
      cancelReason: order.cancelReason,
      cancelledBy: order.cancelledBy,
      estimatedPrepMins: order.estimatedPrepMins,
      estimatedDeliveryMins: order.estimatedDeliveryMins,
      isExpress: order.isExpress,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      items: order.items.map((item) => this.toItemDto(item)),
      statusHistory: order.statusHistory.map((h) => this.toHistoryDto(h)),
      ...(order.user !== undefined && order.user !== null
        ? { customer: { fullName: order.user.fullName, phone: order.user.phone } }
        : {}),
      ...(order.vendor !== undefined && order.vendor !== null
        ? { vendor: { nameEn: order.vendor.nameEn, nameAr: order.vendor.nameAr } }
        : {}),
      ...(driverName !== undefined
        ? { driver: { fullName: driverName } }
        : {}),
    };
  }

  private toItemDto(item: OrderItem): OrderItemResponseDto {
    return {
      id: item.id,
      orderId: item.orderId,
      productId: item.productId,
      variantId: item.variantId,
      nameEn: item.nameEn,
      nameAr: item.nameAr,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      totalPrice: Number(item.totalPrice),
      specialNotes: item.specialNotes,
      modifiersJson: item.modifiersJson,
      createdAt: item.createdAt.toISOString(),
    };
  }

  private toHistoryDto(h: OrderStatusHistory): OrderStatusHistoryResponseDto {
    return {
      id: h.id,
      orderId: h.orderId,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      changedBy: h.changedBy,
      note: h.note,
      createdAt: h.createdAt.toISOString(),
    };
  }
}

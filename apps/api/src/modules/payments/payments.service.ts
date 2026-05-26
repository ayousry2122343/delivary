import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type { PaymentTransaction } from '@prisma/client';
import {
  Prisma,
  PaymentGateway,
  PaymentMethod,
  PaymentStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import type { PaymentGatewayAdapter } from './gateways/payment-gateway.interface';
import { PAYMENT_GATEWAYS } from './gateways/payment-gateway.interface';
import {
  InitiatePaymentDto,
  RefundPaymentDto,
  PaymentListQueryDto,
  PaymentResponseDto,
} from './dto/payment.dto';

const METHOD_TO_GATEWAY: Record<string, PaymentGateway> = {
  [PaymentMethod.COD]: PaymentGateway.COD,
  [PaymentMethod.CARD]: PaymentGateway.PAYMOB,
  [PaymentMethod.WALLET]: PaymentGateway.PAYMOB,
  [PaymentMethod.ONLINE]: PaymentGateway.PAYMOB,
};

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
    @Inject(PAYMENT_GATEWAYS)
    private readonly gateways: Map<string, PaymentGatewayAdapter>,
  ) {}

  async initiatePayment(
    userId: string,
    dto: InitiatePaymentDto,
  ): Promise<PaymentResponseDto> {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, tenantId, userId },
    });
    if (!order) throw new NotFoundException(`Order ${dto.orderId} not found`);

    const existing = await this.prisma.paymentTransaction.findFirst({
      where: {
        orderId: dto.orderId,
        status: { in: [PaymentStatus.COMPLETED, PaymentStatus.PROCESSING] },
      },
    });
    if (existing) {
      throw new BadRequestException('Order already has an active or completed payment');
    }

    const gateway =
      dto.gateway ?? METHOD_TO_GATEWAY[order.paymentMethod] ?? PaymentGateway.MOCK;

    const adapter = this.gateways.get(gateway);
    if (!adapter) {
      throw new BadRequestException(`Gateway ${gateway} is not configured`);
    }

    const amount = Number(order.total);
    const currency = order.currency;

    const transaction = await this.prisma.paymentTransaction.create({
      data: {
        tenantId,
        orderId: dto.orderId,
        userId,
        gateway,
        method: order.paymentMethod,
        status: PaymentStatus.INITIATED,
        amount,
        currency,
      },
    });

    const result = await adapter.charge({
      amount,
      currency,
      orderId: dto.orderId,
    });

    const isCod = gateway === PaymentGateway.COD;

    const updated = await this.prisma.paymentTransaction.update({
      where: { id: transaction.id },
      data: {
        status: result.success
          ? isCod
            ? PaymentStatus.COMPLETED
            : PaymentStatus.PROCESSING
          : PaymentStatus.FAILED,
        gatewayRef: result.gatewayRef,
        gatewayResponse: result.gatewayResponse
          ? (result.gatewayResponse as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        failureReason: result.failureReason,
        ...(result.success && isCod ? { paidAt: new Date() } : {}),
      },
    });

    return this.toDto(updated);
  }

  async confirmPayment(
    transactionId: string,
    gatewayData: Record<string, unknown>,
  ): Promise<PaymentResponseDto> {
    const transaction = await this.prisma.paymentTransaction.findUnique({
      where: { id: transactionId },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');

    if (transaction.status !== PaymentStatus.PROCESSING) {
      throw new BadRequestException(
        `Cannot confirm transaction in ${transaction.status} status`,
      );
    }

    const updated = await this.prisma.paymentTransaction.update({
      where: { id: transactionId },
      data: {
        status: PaymentStatus.COMPLETED,
        paidAt: new Date(),
        gatewayResponse: gatewayData as Prisma.InputJsonValue,
      },
    });

    return this.toDto(updated);
  }

  async refund(
    transactionId: string,
    dto: RefundPaymentDto,
  ): Promise<PaymentResponseDto> {
    const tenantId = this.requireTenant();

    const transaction = await this.prisma.paymentTransaction.findFirst({
      where: { id: transactionId, tenantId },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');

    if (transaction.status !== PaymentStatus.COMPLETED) {
      throw new BadRequestException('Can only refund completed payments');
    }

    const maxRefundable =
      Number(transaction.amount) - Number(transaction.refundedAmount);
    const refundAmount = dto.amount ?? maxRefundable;

    if (refundAmount <= 0 || refundAmount > maxRefundable) {
      throw new BadRequestException(
        `Refund amount must be between 0.01 and ${maxRefundable}`,
      );
    }

    const adapter = this.gateways.get(transaction.gateway);
    if (!adapter) {
      throw new BadRequestException(`Gateway ${transaction.gateway} not configured`);
    }

    const result = await adapter.refund({
      gatewayRef: transaction.gatewayRef ?? '',
      amount: refundAmount,
      currency: transaction.currency,
    });

    if (!result.success) {
      throw new BadRequestException(result.failureReason ?? 'Refund failed at gateway');
    }

    const newRefundedAmount = Number(transaction.refundedAmount) + refundAmount;
    const isFullRefund = newRefundedAmount >= Number(transaction.amount);

    const updated = await this.prisma.paymentTransaction.update({
      where: { id: transactionId },
      data: {
        refundedAmount: newRefundedAmount,
        status: isFullRefund
          ? PaymentStatus.REFUNDED
          : PaymentStatus.PARTIALLY_REFUNDED,
        refundedAt: new Date(),
      },
    });

    return this.toDto(updated);
  }

  async getByOrder(orderId: string): Promise<PaymentResponseDto[]> {
    const tenantId = this.requireTenant();
    const transactions = await this.prisma.paymentTransaction.findMany({
      where: { orderId, tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return transactions.map((t) => this.toDto(t));
  }

  async getById(transactionId: string): Promise<PaymentResponseDto> {
    const tenantId = this.requireTenant();
    const transaction = await this.prisma.paymentTransaction.findFirst({
      where: { id: transactionId, tenantId },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');
    return this.toDto(transaction);
  }

  async list(
    query: PaymentListQueryDto,
  ): Promise<{ data: PaymentResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PaymentTransactionWhereInput = {
      tenantId,
      ...(query.orderId && { orderId: query.orderId }),
      ...(query.status && { status: query.status }),
    };

    const [transactions, total] = await Promise.all([
      this.prisma.paymentTransaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.paymentTransaction.count({ where }),
    ]);

    return { data: transactions.map((t) => this.toDto(t)), total };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(t: PaymentTransaction): PaymentResponseDto {
    return {
      id: t.id,
      tenantId: t.tenantId,
      orderId: t.orderId,
      userId: t.userId,
      gateway: t.gateway,
      method: t.method,
      status: t.status,
      amount: Number(t.amount),
      currency: t.currency,
      gatewayRef: t.gatewayRef,
      gatewayResponse: t.gatewayResponse,
      refundedAmount: Number(t.refundedAmount),
      failureReason: t.failureReason,
      paidAt: t.paidAt?.toISOString() ?? null,
      refundedAt: t.refundedAt?.toISOString() ?? null,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    };
  }
}

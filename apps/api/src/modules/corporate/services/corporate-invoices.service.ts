import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { GenerateInvoiceDto, UpdateInvoiceStatusDto, InvoiceQueryDto } from '../dto/corporate-invoice.dto';

@Injectable()
export class CorporateInvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async generate(accountId: string, dto: GenerateInvoiceDto) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const periodStart = new Date(dto.periodStart);
    const periodEnd = new Date(dto.periodEnd);

    const orderTags = await this.prisma.corporateOrderTag.findMany({
      where: {
        corporateAccountId: accountId,
        createdAt: { gte: periodStart, lte: periodEnd },
      },
      include: {
        order: { select: { id: true, orderNumber: true, total: true } },
        department: { select: { name: true } },
      },
    });

    if (orderTags.length === 0) {
      throw new BadRequestException('No corporate orders found in this period');
    }

    const lineItems = orderTags.map((tag) => ({
      orderId: tag.order.id,
      departmentName: tag.department?.name ?? null,
      description: `Order #${tag.order.orderNumber}`,
      amount: Number(tag.order.total),
    }));

    const subtotal = lineItems.reduce((sum, li) => sum + li.amount, 0);
    const tax = Math.round(subtotal * 0.14 * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;

    const invoiceNumber = `INV-${accountId.slice(-6).toUpperCase()}-${Date.now()}`;

    const invoice = await this.prisma.corporateInvoice.create({
      data: {
        corporateAccountId: accountId,
        invoiceNumber,
        periodStart,
        periodEnd,
        subtotal,
        tax,
        total,
        lineItemsJson: lineItems,
        lineItems: {
          create: lineItems.map((li) => ({
            orderId: li.orderId,
            departmentName: li.departmentName,
            description: li.description,
            amount: li.amount,
          })),
        },
      },
      include: { lineItems: true },
    });

    this.prisma.logAudit('CorporateInvoice', 'CREATE', invoice.id);
    return this.toDto(invoice);
  }

  async findAll(accountId: string, query: InvoiceQueryDto) {
    this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.CorporateInvoiceWhereInput = {
      corporateAccountId: accountId,
      ...(query.status && { status: query.status }),
    };

    const [invoices, total] = await Promise.all([
      this.prisma.corporateInvoice.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
      this.prisma.corporateInvoice.count({ where }),
    ]);

    return { data: invoices.map((inv) => this.toDto(inv)), total };
  }

  async findById(accountId: string, invoiceId: string) {
    this.requireTenant();
    const invoice = await this.prisma.corporateInvoice.findFirst({
      where: { id: invoiceId, corporateAccountId: accountId },
      include: { lineItems: true },
    });
    if (!invoice) throw new NotFoundException(`Invoice ${invoiceId} not found`);
    return this.toDto(invoice);
  }

  async updateStatus(accountId: string, invoiceId: string, dto: UpdateInvoiceStatusDto) {
    this.requireTenant();
    const invoice = await this.prisma.corporateInvoice.findFirst({
      where: { id: invoiceId, corporateAccountId: accountId },
    });
    if (!invoice) throw new NotFoundException(`Invoice ${invoiceId} not found`);

    const account = await this.ensureAccountExists(accountId);

    const data: any = { status: dto.status };
    if (dto.status === 'ISSUED') {
      data.issuedAt = new Date();
      const terms = account.paymentTerms;
      const days = terms === 'NET_15' ? 15 : terms === 'NET_60' ? 60 : 30;
      data.dueAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    } else if (dto.status === 'PAID') {
      data.paidAt = new Date();
    }

    const updated = await this.prisma.corporateInvoice.update({
      where: { id: invoiceId },
      data,
    });

    this.prisma.logAudit('CorporateInvoice', 'UPDATE', invoiceId);
    return this.toDto(updated);
  }

  async getStatement(accountId: string, invoiceId: string) {
    this.requireTenant();
    const invoice = await this.prisma.corporateInvoice.findFirst({
      where: { id: invoiceId, corporateAccountId: accountId },
      include: {
        lineItems: true,
        account: { select: { name: true, billingEmail: true, contactPerson: true, paymentTerms: true } },
      },
    });
    if (!invoice) throw new NotFoundException(`Invoice ${invoiceId} not found`);

    return {
      invoiceNumber: invoice.invoiceNumber,
      account: invoice.account,
      periodStart: invoice.periodStart.toISOString(),
      periodEnd: invoice.periodEnd.toISOString(),
      status: invoice.status,
      subtotal: Number(invoice.subtotal),
      tax: Number(invoice.tax),
      total: Number(invoice.total),
      currency: invoice.currency,
      issuedAt: invoice.issuedAt?.toISOString() ?? null,
      dueAt: invoice.dueAt?.toISOString() ?? null,
      paidAt: invoice.paidAt?.toISOString() ?? null,
      lineItems: invoice.lineItems.map((li) => ({
        orderId: li.orderId,
        departmentName: li.departmentName,
        description: li.description,
        amount: Number(li.amount),
      })),
    };
  }

  private async ensureAccountExists(accountId: string) {
    const tenantId = this.requireTenant();
    const account = await this.prisma.corporateAccount.findFirst({ where: { id: accountId, tenantId } });
    if (!account) throw new NotFoundException(`Corporate account ${accountId} not found`);
    return account;
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(invoice: any) {
    return {
      id: invoice.id,
      corporateAccountId: invoice.corporateAccountId,
      invoiceNumber: invoice.invoiceNumber,
      periodStart: invoice.periodStart.toISOString(),
      periodEnd: invoice.periodEnd.toISOString(),
      status: invoice.status,
      subtotal: Number(invoice.subtotal),
      tax: Number(invoice.tax),
      total: Number(invoice.total),
      currency: invoice.currency,
      issuedAt: invoice.issuedAt?.toISOString() ?? null,
      dueAt: invoice.dueAt?.toISOString() ?? null,
      paidAt: invoice.paidAt?.toISOString() ?? null,
      createdAt: invoice.createdAt.toISOString(),
      ...(invoice.lineItems && {
        lineItems: invoice.lineItems.map((li: any) => ({
          id: li.id,
          orderId: li.orderId,
          departmentName: li.departmentName,
          description: li.description,
          amount: Number(li.amount),
        })),
      }),
    };
  }
}

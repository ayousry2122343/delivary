import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { SpendingReportQueryDto, ExportQueryDto } from '../dto/corporate-report.dto';

@Injectable()
export class CorporateReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async spending(accountId: string, query: SpendingReportQueryDto) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const where: Prisma.CorporateOrderTagWhereInput = {
      corporateAccountId: accountId,
      ...(query.departmentId && { departmentId: query.departmentId }),
      ...(query.memberId && { membershipId: query.memberId }),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from && { gte: new Date(query.from) }),
              ...(query.to && { lte: new Date(query.to) }),
            },
          }
        : {}),
    };

    const tags = await this.prisma.corporateOrderTag.findMany({
      where,
      include: {
        order: { select: { id: true, orderNumber: true, total: true, createdAt: true, vendorId: true } },
        department: { select: { id: true, name: true, code: true } },
        membership: { select: { id: true, userId: true, user: { select: { fullName: true, email: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalSpending = tags.reduce((sum, t) => sum + Number(t.order.total), 0);

    const byDepartment: Record<string, number> = {};
    const byVendor: Record<string, number> = {};

    for (const tag of tags) {
      const deptKey = tag.department?.name ?? 'Unassigned';
      byDepartment[deptKey] = (byDepartment[deptKey] ?? 0) + Number(tag.order.total);
      byVendor[tag.order.vendorId] = (byVendor[tag.order.vendorId] ?? 0) + Number(tag.order.total);
    }

    return {
      totalSpending,
      orderCount: tags.length,
      byDepartment: Object.entries(byDepartment).map(([name, amount]) => ({ name, amount })),
      byVendor: Object.entries(byVendor).map(([vendorId, amount]) => ({ vendorId, amount })),
      orders: tags.map((t) => ({
        orderId: t.order.id,
        orderNumber: t.order.orderNumber,
        amount: Number(t.order.total),
        department: t.department?.name ?? null,
        member: t.membership.user?.fullName ?? t.membership.userId,
        date: t.order.createdAt.toISOString(),
      })),
    };
  }

  async budgetUtilization(accountId: string) {
    this.requireTenant();
    const account = await this.ensureAccountExists(accountId);
    const monthKey = new Date().toISOString().slice(0, 7);

    const departments = await this.prisma.corporateDepartment.findMany({
      where: { corporateAccountId: accountId, isActive: true },
    });

    const deptUtilization = await Promise.all(
      departments.map(async (dept) => {
        const memberships = await this.prisma.corporateMembership.findMany({
          where: { departmentId: dept.id },
          select: { id: true },
        });
        const memberIds = memberships.map((m) => m.id);

        let spent = 0;
        if (memberIds.length > 0) {
          const result = await this.prisma.corporateSpendingRecord.aggregate({
            where: { membershipId: { in: memberIds }, period: 'MONTHLY', periodKey: monthKey },
            _sum: { totalSpent: true },
          });
          spent = Number(result._sum.totalSpent ?? 0);
        }

        return {
          departmentId: dept.id,
          name: dept.name,
          code: dept.code,
          monthlyBudget: dept.monthlyBudget ? Number(dept.monthlyBudget) : null,
          spent,
          utilization: dept.monthlyBudget ? Math.round((spent / Number(dept.monthlyBudget)) * 100) : null,
        };
      }),
    );

    const totalResult = await this.prisma.corporateSpendingRecord.aggregate({
      where: {
        membership: { corporateAccountId: accountId },
        period: 'MONTHLY',
        periodKey: monthKey,
      },
      _sum: { totalSpent: true },
    });

    return {
      accountBudgetCap: account.monthlyBudgetCap ? Number(account.monthlyBudgetCap) : null,
      totalSpent: Number(totalResult._sum.totalSpent ?? 0),
      accountUtilization: account.monthlyBudgetCap
        ? Math.round((Number(totalResult._sum.totalSpent ?? 0) / Number(account.monthlyBudgetCap)) * 100)
        : null,
      departments: deptUtilization,
    };
  }

  async topItems(accountId: string, query: SpendingReportQueryDto) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const where: Prisma.CorporateOrderTagWhereInput = {
      corporateAccountId: accountId,
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from && { gte: new Date(query.from) }),
              ...(query.to && { lte: new Date(query.to) }),
            },
          }
        : {}),
    };

    const tags = await this.prisma.corporateOrderTag.findMany({
      where,
      include: {
        order: {
          select: {
            vendorId: true,
            vendor: { select: { id: true, nameEn: true } },
            items: { select: { nameEn: true, quantity: true, unitPrice: true } },
          },
        },
      },
    });

    const vendorSpending: Record<string, { name: string; total: number; orderCount: number }> = {};
    const itemFrequency: Record<string, { name: string; count: number; total: number }> = {};

    for (const tag of tags) {
      const vid = tag.order.vendorId;
      if (!vendorSpending[vid]) {
        vendorSpending[vid] = { name: tag.order.vendor.nameEn, total: 0, orderCount: 0 };
      }
      vendorSpending[vid].orderCount++;

      for (const item of tag.order.items) {
        const key = item.nameEn;
        if (!itemFrequency[key]) {
          itemFrequency[key] = { name: key, count: 0, total: 0 };
        }
        itemFrequency[key].count += item.quantity;
        itemFrequency[key].total += Number(item.unitPrice) * item.quantity;
        vendorSpending[vid].total += Number(item.unitPrice) * item.quantity;
      }
    }

    return {
      topVendors: Object.values(vendorSpending)
        .sort((a, b) => b.total - a.total)
        .slice(0, 10),
      topItems: Object.values(itemFrequency)
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    };
  }

  async exportCsv(accountId: string, query: ExportQueryDto): Promise<string> {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const where: Prisma.CorporateOrderTagWhereInput = {
      corporateAccountId: accountId,
      ...(query.departmentId && { departmentId: query.departmentId }),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from && { gte: new Date(query.from) }),
              ...(query.to && { lte: new Date(query.to) }),
            },
          }
        : {}),
    };

    const tags = await this.prisma.corporateOrderTag.findMany({
      where,
      include: {
        order: { select: { orderNumber: true, total: true, createdAt: true } },
        department: { select: { name: true, code: true } },
        membership: { select: { user: { select: { fullName: true, email: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const header = 'Order Number,Date,Department,Employee,Amount\n';
    const rows = tags.map((tag) =>
      [
        tag.order.orderNumber,
        tag.order.createdAt.toISOString().slice(0, 10),
        tag.department?.name ?? '',
        tag.membership.user?.fullName ?? '',
        Number(tag.order.total).toFixed(2),
      ].join(','),
    );

    return header + rows.join('\n');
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
}

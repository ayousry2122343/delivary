import {
  Injectable,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CorporateVendorRulesService } from './corporate-vendor-rules.service';

@Injectable()
export class CorporateOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vendorRules: CorporateVendorRulesService,
  ) {}

  async validateCorporateOrder(
    userId: string,
    corporateAccountId: string,
    departmentId: string | undefined,
    orderTotal: number,
    vendorId: string,
  ): Promise<{ corporateAccountId: string; departmentId: string | null; membershipId: string }> {
    const membership = await this.prisma.corporateMembership.findFirst({
      where: { corporateAccountId, userId, status: 'ACTIVE' },
    });
    if (!membership) throw new ForbiddenException('Not an active member of this corporate account');

    const account = await this.prisma.corporateAccount.findUnique({ where: { id: corporateAccountId } });
    if (!account || account.status !== 'ACTIVE') {
      throw new BadRequestException('Corporate account is not active');
    }

    if (account.perOrderMaxAmount && orderTotal > Number(account.perOrderMaxAmount)) {
      throw new BadRequestException(
        `Order total ${orderTotal} exceeds per-order limit of ${account.perOrderMaxAmount}`,
      );
    }

    const vendorAllowed = await this.vendorRules.isVendorAllowed(corporateAccountId, vendorId);
    if (!vendorAllowed) {
      throw new BadRequestException('Vendor is not allowed for this corporate account');
    }

    await this.checkSpendingLimits(membership.id, orderTotal, membership);

    if (account.monthlyBudgetCap) {
      await this.checkMonthlyBudgetCap(corporateAccountId, orderTotal, Number(account.monthlyBudgetCap));
    }

    if (departmentId) {
      const dept = await this.prisma.corporateDepartment.findFirst({
        where: { id: departmentId, corporateAccountId, isActive: true },
      });
      if (!dept) throw new BadRequestException('Department not found or inactive');

      if (dept.monthlyBudget) {
        await this.checkDepartmentBudget(departmentId, orderTotal, Number(dept.monthlyBudget));
      }
    }

    return {
      corporateAccountId,
      departmentId: departmentId ?? membership.departmentId,
      membershipId: membership.id,
    };
  }

  async recordCorporateSpending(
    orderId: string,
    amount: number,
    membershipId: string,
    corporateAccountId: string,
    departmentId: string | null,
    costCenter: string | undefined,
  ): Promise<void> {
    const now = new Date();

    await this.prisma.corporateOrderTag.create({
      data: {
        orderId,
        corporateAccountId,
        departmentId,
        membershipId,
        costCenter: costCenter ?? null,
      },
    });

    const periods = [
      { period: 'DAILY' as const, key: now.toISOString().slice(0, 10) },
      { period: 'WEEKLY' as const, key: this.getWeekKey(now) },
      { period: 'MONTHLY' as const, key: now.toISOString().slice(0, 7) },
    ];

    for (const { period, key } of periods) {
      await this.prisma.corporateSpendingRecord.upsert({
        where: { membershipId_period_periodKey: { membershipId, period, periodKey: key } },
        create: { membershipId, period, periodKey: key, totalSpent: amount },
        update: { totalSpent: { increment: amount } },
      });
    }
  }

  async reverseCorporateSpending(orderId: string): Promise<void> {
    const tag = await this.prisma.corporateOrderTag.findUnique({ where: { orderId } });
    if (!tag) return;

    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) return;

    const amount = Number(order.total);
    const now = new Date();

    const periods = [
      { period: 'DAILY' as const, key: now.toISOString().slice(0, 10) },
      { period: 'WEEKLY' as const, key: this.getWeekKey(now) },
      { period: 'MONTHLY' as const, key: now.toISOString().slice(0, 7) },
    ];

    for (const { period, key } of periods) {
      const record = await this.prisma.corporateSpendingRecord.findUnique({
        where: { membershipId_period_periodKey: { membershipId: tag.membershipId, period, periodKey: key } },
      });
      if (record) {
        const newTotal = Math.max(0, Number(record.totalSpent) - amount);
        await this.prisma.corporateSpendingRecord.update({
          where: { id: record.id },
          data: { totalSpent: newTotal },
        });
      }
    }
  }

  private async checkSpendingLimits(membershipId: string, orderTotal: number, membership: any) {
    const now = new Date();

    const checks = [
      { limit: membership.dailySpendingLimit, period: 'DAILY' as const, key: now.toISOString().slice(0, 10) },
      { limit: membership.weeklySpendingLimit, period: 'WEEKLY' as const, key: this.getWeekKey(now) },
      { limit: membership.monthlySpendingLimit, period: 'MONTHLY' as const, key: now.toISOString().slice(0, 7) },
    ];

    for (const { limit, period, key } of checks) {
      if (!limit) continue;
      const record = await this.prisma.corporateSpendingRecord.findUnique({
        where: { membershipId_period_periodKey: { membershipId, period, periodKey: key } },
      });
      const currentSpent = record ? Number(record.totalSpent) : 0;
      if (currentSpent + orderTotal > Number(limit)) {
        throw new BadRequestException(
          `${period.toLowerCase()} spending limit exceeded: current ${currentSpent} + order ${orderTotal} > limit ${limit}`,
        );
      }
    }
  }

  private async checkMonthlyBudgetCap(accountId: string, orderTotal: number, cap: number) {
    const monthKey = new Date().toISOString().slice(0, 7);
    const result = await this.prisma.corporateSpendingRecord.aggregate({
      where: {
        membership: { corporateAccountId: accountId },
        period: 'MONTHLY',
        periodKey: monthKey,
      },
      _sum: { totalSpent: true },
    });
    const totalSpent = Number(result._sum.totalSpent ?? 0);
    if (totalSpent + orderTotal > cap) {
      throw new BadRequestException(`Monthly corporate budget cap exceeded: ${totalSpent + orderTotal} > ${cap}`);
    }
  }

  private async checkDepartmentBudget(departmentId: string, orderTotal: number, budget: number) {
    const monthKey = new Date().toISOString().slice(0, 7);
    const memberships = await this.prisma.corporateMembership.findMany({
      where: { departmentId },
      select: { id: true },
    });
    const membershipIds = memberships.map((m) => m.id);
    if (membershipIds.length === 0) return;

    const result = await this.prisma.corporateSpendingRecord.aggregate({
      where: {
        membershipId: { in: membershipIds },
        period: 'MONTHLY',
        periodKey: monthKey,
      },
      _sum: { totalSpent: true },
    });
    const totalSpent = Number(result._sum.totalSpent ?? 0);
    if (totalSpent + orderTotal > budget) {
      throw new BadRequestException(`Department monthly budget exceeded: ${totalSpent + orderTotal} > ${budget}`);
    }
  }

  private getWeekKey(date: Date): string {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    const dayOfWeek = d.getDay();
    const diff = d.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    d.setDate(diff);
    return d.toISOString().slice(0, 10);
  }
}

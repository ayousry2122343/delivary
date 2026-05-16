import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { CreateVendorRuleDto } from '../dto/corporate-vendor-rule.dto';

@Injectable()
export class CorporateVendorRulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(accountId: string, dto: CreateVendorRuleDto) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const existingRules = await this.prisma.corporateVendorRule.findMany({
      where: { corporateAccountId: accountId },
      take: 1,
    });

    if (existingRules.length > 0 && existingRules[0].ruleType !== dto.ruleType) {
      throw new BadRequestException(
        `Account already uses ${existingRules[0].ruleType} rules. Cannot mix ALLOW and DENY.`,
      );
    }

    const existing = await this.prisma.corporateVendorRule.findUnique({
      where: { corporateAccountId_vendorId: { corporateAccountId: accountId, vendorId: dto.vendorId } },
    });
    if (existing) throw new ConflictException('Vendor rule already exists for this vendor');

    const rule = await this.prisma.corporateVendorRule.create({
      data: {
        corporateAccountId: accountId,
        vendorId: dto.vendorId,
        ruleType: dto.ruleType,
      },
    });
    this.prisma.logAudit('CorporateVendorRule', 'CREATE', rule.id);
    return this.toDto(rule);
  }

  async findAll(accountId: string) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const rules = await this.prisma.corporateVendorRule.findMany({
      where: { corporateAccountId: accountId },
      include: { vendor: { select: { id: true, nameEn: true, nameAr: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rules.map((r) => this.toDto(r));
  }

  async remove(accountId: string, ruleId: string) {
    this.requireTenant();
    const rule = await this.prisma.corporateVendorRule.findFirst({
      where: { id: ruleId, corporateAccountId: accountId },
    });
    if (!rule) throw new NotFoundException(`Vendor rule ${ruleId} not found`);

    await this.prisma.corporateVendorRule.delete({ where: { id: ruleId } });
    this.prisma.logAudit('CorporateVendorRule', 'DELETE', ruleId);
  }

  async isVendorAllowed(accountId: string, vendorId: string): Promise<boolean> {
    const rules = await this.prisma.corporateVendorRule.findMany({
      where: { corporateAccountId: accountId },
    });

    if (rules.length === 0) return true;

    const ruleType = rules[0].ruleType;
    const vendorInList = rules.some((r) => r.vendorId === vendorId);

    if (ruleType === 'ALLOW') return vendorInList;
    return !vendorInList;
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

  private toDto(rule: any) {
    return {
      id: rule.id,
      corporateAccountId: rule.corporateAccountId,
      vendorId: rule.vendorId,
      ruleType: rule.ruleType,
      createdAt: rule.createdAt.toISOString(),
      ...(rule.vendor && { vendor: rule.vendor }),
    };
  }
}

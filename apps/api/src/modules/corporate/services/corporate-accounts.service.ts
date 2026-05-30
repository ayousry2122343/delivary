import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  CreateCorporateAccountDto,
  UpdateCorporateAccountDto,
  UpdateCorporateAccountStatusDto,
  CorporateAccountQueryDto,
} from '../dto/corporate-account.dto';

@Injectable()
export class CorporateAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(dto: CreateCorporateAccountDto) {
    const tenantId = this.requireTenant();
    const account = await this.prisma.corporateAccount.create({
      data: {
        tenantId,
        name: dto.name,
        registrationNumber: dto.registrationNumber ?? null,
        billingEmail: dto.billingEmail,
        billingPhone: dto.billingPhone ?? null,
        contactPerson: dto.contactPerson,
        contactEmail: dto.contactEmail,
        contactPhone: dto.contactPhone ?? null,
        paymentTerms: dto.paymentTerms ?? undefined,
        monthlyBudgetCap: dto.monthlyBudgetCap ?? null,
        perOrderMaxAmount: dto.perOrderMaxAmount ?? null,
      },
    });
    this.prisma.logAudit('CorporateAccount', 'CREATE', account.id);
    return this.toDto(account);
  }

  async findAll(query: CorporateAccountQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.CorporateAccountWhereInput = {
      tenantId,
      ...(query.status && { status: query.status }),
    };

    const [accounts, total] = await Promise.all([
      this.prisma.corporateAccount.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { members: true, orderTags: true } } },
      }),
      this.prisma.corporateAccount.count({ where }),
    ]);

    return { data: accounts.map((a) => this.toDto(a)), total };
  }

  async findById(id: string) {
    const tenantId = this.requireTenant();
    const account = await this.prisma.corporateAccount.findFirst({ where: { id, tenantId } });
    if (!account) throw new NotFoundException(`Corporate account ${id} not found`);
    return this.toDto(account);
  }

  async update(id: string, dto: UpdateCorporateAccountDto) {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.corporateAccount.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException(`Corporate account ${id} not found`);

    const updated = await this.prisma.corporateAccount.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.registrationNumber !== undefined && { registrationNumber: dto.registrationNumber }),
        ...(dto.billingEmail !== undefined && { billingEmail: dto.billingEmail }),
        ...(dto.billingPhone !== undefined && { billingPhone: dto.billingPhone }),
        ...(dto.contactPerson !== undefined && { contactPerson: dto.contactPerson }),
        ...(dto.contactEmail !== undefined && { contactEmail: dto.contactEmail }),
        ...(dto.contactPhone !== undefined && { contactPhone: dto.contactPhone }),
        ...(dto.paymentTerms !== undefined && { paymentTerms: dto.paymentTerms }),
        ...(dto.monthlyBudgetCap !== undefined && { monthlyBudgetCap: dto.monthlyBudgetCap }),
        ...(dto.perOrderMaxAmount !== undefined && { perOrderMaxAmount: dto.perOrderMaxAmount }),
      },
    });

    this.prisma.logAudit('CorporateAccount', 'UPDATE', id);
    return this.toDto(updated);
  }

  async updateStatus(id: string, dto: UpdateCorporateAccountStatusDto) {
    const tenantId = this.requireTenant();
    const existing = await this.prisma.corporateAccount.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException(`Corporate account ${id} not found`);

    const updated = await this.prisma.corporateAccount.update({
      where: { id },
      data: { status: dto.status },
    });

    this.prisma.logAudit('CorporateAccount', 'UPDATE', id);
    return this.toDto(updated);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(account: any) {
    return {
      id: account.id,
      tenantId: account.tenantId,
      name: account.name,
      registrationNumber: account.registrationNumber,
      billingEmail: account.billingEmail,
      billingPhone: account.billingPhone,
      contactPerson: account.contactPerson,
      contactEmail: account.contactEmail,
      contactPhone: account.contactPhone,
      paymentTerms: account.paymentTerms,
      status: account.status,
      monthlyBudgetCap: account.monthlyBudgetCap ? Number(account.monthlyBudgetCap) : null,
      perOrderMaxAmount: account.perOrderMaxAmount ? Number(account.perOrderMaxAmount) : null,
      currency: account.currency,
      createdAt: account.createdAt.toISOString(),
      updatedAt: account.updatedAt.toISOString(),
      ...(account._count && {
        _count: {
          members: account._count.members,
          orderTags: account._count.orderTags,
        },
      }),
    };
  }
}

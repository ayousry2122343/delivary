import { Injectable, NotFoundException, ForbiddenException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { CreateCorporateDepartmentDto, UpdateCorporateDepartmentDto } from '../dto/corporate-department.dto';

@Injectable()
export class CorporateDepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(accountId: string, dto: CreateCorporateDepartmentDto) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const existing = await this.prisma.corporateDepartment.findUnique({
      where: { corporateAccountId_code: { corporateAccountId: accountId, code: dto.code } },
    });
    if (existing) throw new ConflictException(`Department code "${dto.code}" already exists`);

    const dept = await this.prisma.corporateDepartment.create({
      data: {
        corporateAccountId: accountId,
        name: dto.name,
        code: dto.code,
        monthlyBudget: dto.monthlyBudget ?? null,
      },
    });
    this.prisma.logAudit('CorporateDepartment', 'CREATE', dept.id);
    return this.toDto(dept);
  }

  async findAll(accountId: string) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const depts = await this.prisma.corporateDepartment.findMany({
      where: { corporateAccountId: accountId },
      orderBy: { name: 'asc' },
    });
    return depts.map((d) => this.toDto(d));
  }

  async update(accountId: string, deptId: string, dto: UpdateCorporateDepartmentDto) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const dept = await this.prisma.corporateDepartment.findFirst({
      where: { id: deptId, corporateAccountId: accountId },
    });
    if (!dept) throw new NotFoundException(`Department ${deptId} not found`);

    const updated = await this.prisma.corporateDepartment.update({
      where: { id: deptId },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.monthlyBudget !== undefined && { monthlyBudget: dto.monthlyBudget }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
    this.prisma.logAudit('CorporateDepartment', 'UPDATE', deptId);
    return this.toDto(updated);
  }

  async deactivate(accountId: string, deptId: string) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const dept = await this.prisma.corporateDepartment.findFirst({
      where: { id: deptId, corporateAccountId: accountId },
    });
    if (!dept) throw new NotFoundException(`Department ${deptId} not found`);

    const updated = await this.prisma.corporateDepartment.update({
      where: { id: deptId },
      data: { isActive: false },
    });
    this.prisma.logAudit('CorporateDepartment', 'UPDATE', deptId);
    return this.toDto(updated);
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

  private toDto(dept: any) {
    return {
      id: dept.id,
      corporateAccountId: dept.corporateAccountId,
      name: dept.name,
      code: dept.code,
      monthlyBudget: dept.monthlyBudget ? Number(dept.monthlyBudget) : null,
      isActive: dept.isActive,
      createdAt: dept.createdAt.toISOString(),
      updatedAt: dept.updatedAt.toISOString(),
    };
  }
}

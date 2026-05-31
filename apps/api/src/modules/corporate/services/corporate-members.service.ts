import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  InviteMemberDto,
  LinkMemberDto,
  UpdateMemberDto,
  UpdateMemberStatusDto,
  MemberQueryDto,
} from '../dto/corporate-member.dto';

@Injectable()
export class CorporateMembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async requireCorpAdmin(accountId: string, userId: string) {
    const m = await this.prisma.corporateMembership.findFirst({
      where: { corporateAccountId: accountId, userId, role: 'ADMIN', status: 'ACTIVE' },
    });
    if (!m) throw new ForbiddenException('Not a corporate admin for this account');
    return m;
  }

  async invite(accountId: string, dto: InviteMemberDto) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    if (!dto.inviteEmail && !dto.invitePhone) {
      throw new BadRequestException('Either inviteEmail or invitePhone is required');
    }

    const membership = await this.prisma.corporateMembership.create({
      data: {
        corporateAccountId: accountId,
        departmentId: dto.departmentId ?? null,
        role: dto.role ?? 'MEMBER',
        status: 'INVITED',
        inviteEmail: dto.inviteEmail ?? null,
        invitePhone: dto.invitePhone ?? null,
        dailySpendingLimit: dto.dailySpendingLimit ?? null,
        weeklySpendingLimit: dto.weeklySpendingLimit ?? null,
        monthlySpendingLimit: dto.monthlySpendingLimit ?? null,
      },
    });
    this.prisma.logAudit('CorporateMembership', 'CREATE', membership.id);
    return this.toDto(membership);
  }

  async link(accountId: string, dto: LinkMemberDto) {
    this.requireTenant();
    await this.ensureAccountExists(accountId);

    const existingMember = await this.prisma.corporateMembership.findFirst({
      where: { corporateAccountId: accountId, userId: dto.userId, status: { in: ['ACTIVE', 'INVITED'] } },
    });
    if (existingMember) throw new ConflictException('User is already a member of this account');

    const membership = await this.prisma.corporateMembership.create({
      data: {
        corporateAccountId: accountId,
        departmentId: dto.departmentId ?? null,
        userId: dto.userId,
        role: dto.role ?? 'MEMBER',
        status: 'ACTIVE',
        joinedAt: new Date(),
        dailySpendingLimit: dto.dailySpendingLimit ?? null,
        weeklySpendingLimit: dto.weeklySpendingLimit ?? null,
        monthlySpendingLimit: dto.monthlySpendingLimit ?? null,
      },
    });
    this.prisma.logAudit('CorporateMembership', 'CREATE', membership.id);
    return this.toDto(membership);
  }

  async acceptInvite(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const invite = await this.prisma.corporateMembership.findFirst({
      where: {
        status: 'INVITED',
        OR: [
          { inviteEmail: user.email ?? undefined },
          { invitePhone: user.phone ?? undefined },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!invite) throw new NotFoundException('No pending invite found for your account');

    const updated = await this.prisma.corporateMembership.update({
      where: { id: invite.id },
      data: { userId, status: 'ACTIVE', joinedAt: new Date() },
    });
    this.prisma.logAudit('CorporateMembership', 'UPDATE', updated.id);
    return this.toDto(updated);
  }

  async findAll(accountId: string, query: MemberQueryDto) {
    this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.CorporateMembershipWhereInput = {
      corporateAccountId: accountId,
      ...(query.departmentId && { departmentId: query.departmentId }),
      ...(query.status && { status: query.status }),
    };

    const [members, total] = await Promise.all([
      this.prisma.corporateMembership.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true } },
          department: { select: { id: true, name: true, code: true } },
        },
      }),
      this.prisma.corporateMembership.count({ where }),
    ]);

    return { data: members.map((m) => this.toDto(m)), total };
  }

  async update(accountId: string, memberId: string, dto: UpdateMemberDto) {
    this.requireTenant();
    const member = await this.prisma.corporateMembership.findFirst({
      where: { id: memberId, corporateAccountId: accountId },
    });
    if (!member) throw new NotFoundException(`Member ${memberId} not found`);

    const updated = await this.prisma.corporateMembership.update({
      where: { id: memberId },
      data: {
        ...(dto.departmentId !== undefined && { departmentId: dto.departmentId }),
        ...(dto.role !== undefined && { role: dto.role }),
        ...(dto.dailySpendingLimit !== undefined && { dailySpendingLimit: dto.dailySpendingLimit }),
        ...(dto.weeklySpendingLimit !== undefined && { weeklySpendingLimit: dto.weeklySpendingLimit }),
        ...(dto.monthlySpendingLimit !== undefined && { monthlySpendingLimit: dto.monthlySpendingLimit }),
      },
    });
    this.prisma.logAudit('CorporateMembership', 'UPDATE', memberId);
    return this.toDto(updated);
  }

  async updateStatus(accountId: string, memberId: string, dto: UpdateMemberStatusDto) {
    this.requireTenant();
    const member = await this.prisma.corporateMembership.findFirst({
      where: { id: memberId, corporateAccountId: accountId },
    });
    if (!member) throw new NotFoundException(`Member ${memberId} not found`);

    const updated = await this.prisma.corporateMembership.update({
      where: { id: memberId },
      data: { status: dto.status },
    });
    this.prisma.logAudit('CorporateMembership', 'UPDATE', memberId);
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

  private toDto(membership: any) {
    return {
      id: membership.id,
      corporateAccountId: membership.corporateAccountId,
      departmentId: membership.departmentId,
      userId: membership.userId,
      role: membership.role,
      status: membership.status,
      inviteEmail: membership.inviteEmail,
      invitePhone: membership.invitePhone,
      dailySpendingLimit: membership.dailySpendingLimit ? Number(membership.dailySpendingLimit) : null,
      weeklySpendingLimit: membership.weeklySpendingLimit ? Number(membership.weeklySpendingLimit) : null,
      monthlySpendingLimit: membership.monthlySpendingLimit ? Number(membership.monthlySpendingLimit) : null,
      joinedAt: membership.joinedAt?.toISOString() ?? null,
      createdAt: membership.createdAt.toISOString(),
      ...(membership.user && { user: membership.user }),
      ...(membership.department && { department: membership.department }),
    };
  }
}

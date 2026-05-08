import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import {
  AuditAction,
  Prisma,
  TicketStatus,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import {
  CreateTicketDto,
  TicketListQueryDto,
  AssignTicketDto,
  UpdatePriorityDto,
} from './dto/ticket.dto';

interface AuthUser {
  id: string;
  tenantId: string | null;
  role: string;
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  OPEN: ['IN_PROGRESS', 'ESCALATED', 'CLOSED'],
  IN_PROGRESS: ['ESCALATED', 'RESOLVED'],
  ESCALATED: ['IN_PROGRESS', 'RESOLVED'],
  RESOLVED: ['CLOSED'],
};

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(userId: string, dto: CreateTicketDto) {
    const tenantId = this.requireTenant();

    let vendorId = dto.vendorId ?? null;

    if (dto.orderId) {
      const order = await this.prisma.order.findFirst({
        where: { id: dto.orderId, tenantId, userId },
        select: { vendorId: true },
      });
      if (!order) {
        throw new NotFoundException('Order not found or does not belong to you');
      }
      vendorId = order.vendorId;
    } else if (vendorId) {
      const vendor = await this.prisma.vendor.findFirst({
        where: { id: vendorId, tenantId },
        select: { id: true },
      });
      if (!vendor) {
        throw new NotFoundException('Vendor not found');
      }
    }

    const ticketNumber = await this.generateTicketNumber(tenantId);

    const ticket = await this.prisma.supportTicket.create({
      data: {
        tenantId,
        ticketNumber,
        category: dto.category,
        priority: dto.priority ?? 'MEDIUM',
        subject: dto.subject,
        description: dto.description,
        createdById: userId,
        orderId: dto.orderId ?? null,
        vendorId,
      },
    });

    this.prisma.logAudit('SupportTicket', AuditAction.CREATE, ticket.id);
    return ticket;
  }

  async list(user: AuthUser, query: TicketListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.SupportTicketWhereInput = { tenantId };

    if (
      user.role === UserRole.CUSTOMER ||
      user.role === UserRole.DRIVER
    ) {
      where.createdById = user.id;
    } else if (user.role === UserRole.VENDOR_OWNER) {
      const vendor = await this.prisma.vendor.findFirst({
        where: { ownerId: user.id, tenantId },
        select: { id: true },
      });
      where.vendorId = vendor?.id ?? 'no-match';
    } else if (user.role === UserRole.SUPPORT_AGENT && query.assignedToMe) {
      where.assignedToId = user.id;
    }

    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.category) where.category = query.category;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          createdBy: { select: { id: true, fullName: true, role: true } },
          assignedTo: { select: { id: true, fullName: true, role: true } },
        },
      }),
      this.prisma.supportTicket.count({ where }),
    ]);

    return { data, total };
  }

  async findOneWithAccessCheck(ticketId: string, user: AuthUser) {
    const tenantId = this.requireTenant();

    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, tenantId },
      include: {
        createdBy: { select: { id: true, fullName: true, role: true } },
        assignedTo: { select: { id: true, fullName: true, role: true } },
        order: { select: { id: true, orderNumber: true, status: true } },
        vendor: { select: { id: true, nameEn: true } },
      },
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    await this.checkAccess(ticket, user);
    return ticket;
  }

  async assign(ticketId: string, dto: AssignTicketDto, user: AuthUser) {
    const ticket = await this.findOneWithAccessCheck(ticketId, user);
    this.validateTransition(ticket.status, TicketStatus.IN_PROGRESS);

    const targetUser = await this.prisma.user.findFirst({
      where: {
        id: dto.assignedToId,
        tenantId: ticket.tenantId,
        role: { in: [UserRole.SUPPORT_AGENT, UserRole.TENANT_ADMIN] },
        status: 'ACTIVE',
      },
    });
    if (!targetUser) {
      throw new BadRequestException(
        'Target user not found or not a support agent/admin',
      );
    }

    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        assignedToId: dto.assignedToId,
        status: TicketStatus.IN_PROGRESS,
      },
    });

    this.prisma.logAudit('SupportTicket', AuditAction.UPDATE, ticketId);
    return updated;
  }

  async escalate(ticketId: string, user: AuthUser) {
    const ticket = await this.findOneWithAccessCheck(ticketId, user);
    this.validateTransition(ticket.status, TicketStatus.ESCALATED);

    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: TicketStatus.ESCALATED,
        escalatedAt: new Date(),
      },
    });

    this.prisma.logAudit('SupportTicket', AuditAction.UPDATE, ticketId);
    return updated;
  }

  async resolve(ticketId: string, user: AuthUser) {
    const ticket = await this.findOneWithAccessCheck(ticketId, user);
    this.validateTransition(ticket.status, TicketStatus.RESOLVED);

    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: TicketStatus.RESOLVED,
        resolvedAt: new Date(),
      },
    });

    this.prisma.logAudit('SupportTicket', AuditAction.UPDATE, ticketId);
    return updated;
  }

  async close(ticketId: string, user: AuthUser) {
    const ticket = await this.findOneWithAccessCheck(ticketId, user);
    this.validateTransition(ticket.status, TicketStatus.CLOSED);

    if (
      user.role !== UserRole.TENANT_ADMIN &&
      user.role !== UserRole.PLATFORM_SUPER_ADMIN &&
      user.role !== UserRole.SUPPORT_AGENT &&
      ticket.createdById !== user.id
    ) {
      throw new ForbiddenException('Only the creator or staff can close tickets');
    }

    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: TicketStatus.CLOSED,
        closedAt: new Date(),
      },
    });

    this.prisma.logAudit('SupportTicket', AuditAction.UPDATE, ticketId);
    return updated;
  }

  async updatePriority(
    ticketId: string,
    dto: UpdatePriorityDto,
    user: AuthUser,
  ) {
    await this.findOneWithAccessCheck(ticketId, user);

    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: { priority: dto.priority },
    });

    this.prisma.logAudit('SupportTicket', AuditAction.UPDATE, ticketId);
    return updated;
  }

  async transitionToInProgress(ticketId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });
    if (ticket && ticket.status === TicketStatus.OPEN) {
      await this.prisma.supportTicket.update({
        where: { id: ticketId },
        data: { status: TicketStatus.IN_PROGRESS },
      });
    }
  }

  private async checkAccess(
    ticket: { createdById: string; assignedToId: string | null; vendorId: string | null; tenantId: string },
    user: AuthUser,
  ) {
    if (
      user.role === UserRole.TENANT_ADMIN ||
      user.role === UserRole.PLATFORM_SUPER_ADMIN ||
      user.role === UserRole.SUPPORT_AGENT
    ) {
      return;
    }

    if (ticket.createdById === user.id) return;

    if (user.role === UserRole.VENDOR_OWNER && ticket.vendorId) {
      const vendor = await this.prisma.vendor.findFirst({
        where: { id: ticket.vendorId, ownerId: user.id },
        select: { id: true },
      });
      if (vendor) return;
    }

    throw new ForbiddenException('You do not have access to this ticket');
  }

  private validateTransition(current: string, target: string) {
    const allowed = VALID_TRANSITIONS[current];
    if (!allowed || !allowed.includes(target)) {
      throw new BadRequestException(
        `Cannot transition from ${current} to ${target}`,
      );
    }
  }

  private async generateTicketNumber(tenantId: string): Promise<string> {
    const count = await this.prisma.supportTicket.count({
      where: { tenantId },
    });
    return `TKT-${String(count + 1).padStart(5, '0')}`;
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}

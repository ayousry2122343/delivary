import {
  Injectable,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { TicketStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TicketsService } from '../tickets/tickets.service';
import { CreateTicketMessageDto, MessageListQueryDto } from './dto/ticket-message.dto';

interface AuthUser {
  id: string;
  tenantId: string | null;
  role: string;
}

const STAFF_ROLES: Set<string> = new Set([
  UserRole.SUPPORT_AGENT,
  UserRole.TENANT_ADMIN,
  UserRole.PLATFORM_SUPER_ADMIN,
]);

@Injectable()
export class SupportChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: TicketsService,
  ) {}

  async addMessage(ticketId: string, user: AuthUser, dto: CreateTicketMessageDto) {
    const ticket = await this.tickets.findOneWithAccessCheck(ticketId, user);

    if (ticket.status === TicketStatus.CLOSED) {
      throw new BadRequestException('Cannot add messages to a closed ticket');
    }

    if (dto.isInternal && !STAFF_ROLES.has(user.role as UserRole)) {
      throw new ForbiddenException('Only staff can send internal messages');
    }

    const message = await this.prisma.ticketMessage.create({
      data: {
        ticketId,
        senderId: user.id,
        body: dto.body,
        isInternal: dto.isInternal ?? false,
      },
      include: {
        sender: { select: { id: true, fullName: true, role: true } },
      },
    });

    if (
      ticket.status === TicketStatus.OPEN &&
      STAFF_ROLES.has(user.role as UserRole)
    ) {
      await this.tickets.transitionToInProgress(ticketId);
    }

    return message;
  }

  async listMessages(ticketId: string, user: AuthUser, query: MessageListQueryDto) {
    await this.tickets.findOneWithAccessCheck(ticketId, user);

    const page = query.page ?? 1;
    const limit = query.limit ?? 50;

    const isStaff = STAFF_ROLES.has(user.role as UserRole);
    const where = {
      ticketId,
      ...(!isStaff && { isInternal: false }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.ticketMessage.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          sender: { select: { id: true, fullName: true, role: true } },
        },
      }),
      this.prisma.ticketMessage.count({ where }),
    ]);

    return { data, total };
  }
}

# Support Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a ticket-based support system with message threads, role-based access, order linking, and status lifecycle management.

**Architecture:** Two NestJS modules — `TicketsModule` (ticket CRUD, assignment, status transitions) and `SupportChatModule` (message threads on tickets). `SupportChatModule` imports `TicketsModule` for access-check reuse. Both follow the existing `controller → service → dto` pattern with `TenantContextService` multi-tenancy.

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest

---

## File Structure

### New files

| File | Responsibility |
|------|---------------|
| `apps/api/src/modules/tickets/tickets.module.ts` | Module definition, exports `TicketsService` |
| `apps/api/src/modules/tickets/tickets.controller.ts` | 8 endpoints under `/support/tickets` |
| `apps/api/src/modules/tickets/tickets.service.ts` | Ticket CRUD, assignment, status transitions, access checks |
| `apps/api/src/modules/tickets/dto/ticket.dto.ts` | `CreateTicketDto`, `TicketListQueryDto`, `AssignTicketDto`, `UpdatePriorityDto` |
| `apps/api/src/modules/support-chat/support-chat.module.ts` | Module definition, imports `TicketsModule` |
| `apps/api/src/modules/support-chat/support-chat.controller.ts` | 2 endpoints for ticket messages |
| `apps/api/src/modules/support-chat/support-chat.service.ts` | Message CRUD, internal-note filtering, auto-transition |
| `apps/api/src/modules/support-chat/dto/ticket-message.dto.ts` | `CreateTicketMessageDto`, `MessageListQueryDto` |
| `apps/api/test/support-tickets.e2e-spec.ts` | E2e tests for ticket lifecycle |
| `apps/api/test/support-chat.e2e-spec.ts` | E2e tests for message threads |

### Modified files

| File | Change |
|------|--------|
| `apps/api/prisma/schema.prisma` | Add 3 enums, 2 models, relations on User/Order/Vendor |
| `apps/api/src/app.module.ts` | Import `TicketsModule` and `SupportChatModule` |

---

## Task 1: Prisma Schema — Enums, Models, and Relations

**Files:**
- Modify: `apps/api/prisma/schema.prisma`

- [ ] **Step 1: Add enums and models to schema**

Open `apps/api/prisma/schema.prisma`. After the `DriverDailyStats` model (end of file, around line 1419), add:

```prisma
// ───────────────────────────── Support ─────────────────────────────

enum TicketStatus {
  OPEN
  IN_PROGRESS
  ESCALATED
  RESOLVED
  CLOSED
}

enum TicketPriority {
  LOW
  MEDIUM
  HIGH
}

enum TicketCategory {
  ORDER_ISSUE
  PAYMENT_ISSUE
  DELIVERY_ISSUE
  ACCOUNT_ISSUE
  APP_BUG
  OTHER
}

model SupportTicket {
  id            String          @id @default(cuid())
  tenantId      String
  ticketNumber  String
  category      TicketCategory
  priority      TicketPriority  @default(MEDIUM)
  status        TicketStatus    @default(OPEN)
  subject       String
  description   String
  createdById   String
  orderId       String?
  vendorId      String?
  assignedToId  String?
  escalatedToId String?
  resolvedAt    DateTime?
  closedAt      DateTime?
  escalatedAt   DateTime?
  createdAt     DateTime        @default(now())
  updatedAt     DateTime        @updatedAt

  createdBy     User            @relation("ticketsCreated", fields: [createdById], references: [id], onDelete: Restrict)
  assignedTo    User?           @relation("ticketsAssigned", fields: [assignedToId], references: [id], onDelete: SetNull)
  escalatedTo   User?           @relation("ticketsEscalated", fields: [escalatedToId], references: [id], onDelete: SetNull)
  order         Order?          @relation(fields: [orderId], references: [id], onDelete: SetNull)
  vendor        Vendor?         @relation(fields: [vendorId], references: [id], onDelete: SetNull)
  messages      TicketMessage[]

  @@unique([tenantId, ticketNumber])
  @@index([tenantId, status])
  @@index([tenantId, assignedToId])
  @@index([tenantId, createdById])
  @@index([tenantId, vendorId])
  @@index([tenantId, orderId])
  @@map("support_tickets")
}

model TicketMessage {
  id         String        @id @default(cuid())
  ticketId   String
  senderId   String
  body       String
  isInternal Boolean       @default(false)
  createdAt  DateTime      @default(now())

  ticket     SupportTicket @relation(fields: [ticketId], references: [id], onDelete: Cascade)
  sender     User          @relation("ticketMessages", fields: [senderId], references: [id], onDelete: Restrict)

  @@index([ticketId, createdAt])
  @@map("ticket_messages")
}
```

- [ ] **Step 2: Add relation fields to User model**

Find the `model User` block (around line 167). Add these relation fields at the end of the block (before the closing `}`), after the existing relation arrays:

```prisma
  ticketsCreated   SupportTicket[] @relation("ticketsCreated")
  ticketsAssigned  SupportTicket[] @relation("ticketsAssigned")
  ticketsEscalated SupportTicket[] @relation("ticketsEscalated")
  ticketMessages   TicketMessage[] @relation("ticketMessages")
```

- [ ] **Step 3: Add relation field to Order model**

Find the `model Order` block (around line 827). Add after the `review` relation:

```prisma
  tickets         SupportTicket[]
```

- [ ] **Step 4: Add relation field to Vendor model**

Find the `model Vendor` block. Add after the existing relation arrays:

```prisma
  tickets         SupportTicket[]
```

- [ ] **Step 5: Generate and apply migration**

Run:
```bash
cd apps/api && npx prisma migrate dev --name add_support_tickets
```

Expected: Migration created and applied successfully. Prisma client regenerated.

- [ ] **Step 6: Verify Prisma client types**

Run:
```bash
cd apps/api && npx prisma generate
```

Expected: `Generated Prisma Client` output. No errors.

- [ ] **Step 7: Commit**

```bash
git add apps/api/prisma/
git commit -m "feat(support): add SupportTicket and TicketMessage schema models"
```

---

## Task 2: Ticket DTOs

**Files:**
- Create: `apps/api/src/modules/tickets/dto/ticket.dto.ts`

- [ ] **Step 1: Create the DTO file**

Create `apps/api/src/modules/tickets/dto/ticket.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  Max,
  IsBoolean,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { TicketCategory, TicketPriority, TicketStatus } from '@prisma/client';

export class CreateTicketDto {
  @ApiProperty({ minLength: 5, maxLength: 200 })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  subject: string;

  @ApiProperty({ minLength: 10, maxLength: 2000 })
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description: string;

  @ApiProperty({ enum: TicketCategory })
  @IsEnum(TicketCategory)
  category: TicketCategory;

  @ApiPropertyOptional({ enum: TicketPriority, default: 'MEDIUM' })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  orderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendorId?: string;
}

export class TicketListQueryDto {
  @ApiPropertyOptional({ enum: TicketStatus })
  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  @ApiPropertyOptional({ enum: TicketPriority })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @ApiPropertyOptional({ enum: TicketCategory })
  @IsOptional()
  @IsEnum(TicketCategory)
  category?: TicketCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  assignedToMe?: boolean;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class AssignTicketDto {
  @ApiProperty()
  @IsString()
  assignedToId: string;
}

export class UpdatePriorityDto {
  @ApiProperty({ enum: TicketPriority })
  @IsEnum(TicketPriority)
  priority: TicketPriority;
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/modules/tickets/
git commit -m "feat(support): add ticket DTOs"
```

---

## Task 3: TicketsService

**Files:**
- Create: `apps/api/src/modules/tickets/tickets.service.ts`

- [ ] **Step 1: Create the service file**

Create `apps/api/src/modules/tickets/tickets.service.ts`:

```typescript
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
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/modules/tickets/
git commit -m "feat(support): add TicketsService with CRUD, assignment, and status transitions"
```

---

## Task 4: TicketsController

**Files:**
- Create: `apps/api/src/modules/tickets/tickets.controller.ts`

- [ ] **Step 1: Create the controller file**

Create `apps/api/src/modules/tickets/tickets.controller.ts`:

```typescript
import {
  Controller,
  Post,
  Get,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { TicketsService } from './tickets.service';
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

@ApiTags('support')
@ApiBearerAuth()
@Controller('support/tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Post()
  @Roles(UserRole.CUSTOMER, UserRole.DRIVER, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Create a support ticket' })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTicketDto,
  ) {
    return { data: await this.tickets.create(user.id, dto) };
  }

  @Get()
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.SUPPORT_AGENT,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'List tickets (role-filtered)' })
  async list(
    @CurrentUser() user: AuthUser,
    @Query() query: TicketListQueryDto,
  ) {
    const result = await this.tickets.list(user, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get(':id')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.SUPPORT_AGENT,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Get ticket detail' })
  async findOne(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.findOneWithAccessCheck(id, user) };
  }

  @Patch(':id/assign')
  @Roles(UserRole.TENANT_ADMIN, UserRole.SUPPORT_AGENT)
  @ApiOperation({ summary: 'Assign ticket to agent/admin' })
  async assign(
    @Param('id') id: string,
    @Body() dto: AssignTicketDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.assign(id, dto, user) };
  }

  @Patch(':id/escalate')
  @Roles(UserRole.SUPPORT_AGENT)
  @ApiOperation({ summary: 'Escalate ticket' })
  async escalate(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.escalate(id, user) };
  }

  @Patch(':id/resolve')
  @Roles(UserRole.TENANT_ADMIN, UserRole.SUPPORT_AGENT)
  @ApiOperation({ summary: 'Resolve ticket' })
  async resolve(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.resolve(id, user) };
  }

  @Patch(':id/close')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.SUPPORT_AGENT,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Close ticket' })
  async close(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.close(id, user) };
  }

  @Patch(':id/priority')
  @Roles(UserRole.TENANT_ADMIN, UserRole.SUPPORT_AGENT)
  @ApiOperation({ summary: 'Update ticket priority' })
  async updatePriority(
    @Param('id') id: string,
    @Body() dto: UpdatePriorityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.updatePriority(id, dto, user) };
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/modules/tickets/
git commit -m "feat(support): add TicketsController with 8 endpoints"
```

---

## Task 5: TicketsModule + Wire into AppModule

**Files:**
- Create: `apps/api/src/modules/tickets/tickets.module.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create the module file**

Create `apps/api/src/modules/tickets/tickets.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [TicketsController],
  providers: [TicketsService],
  exports: [TicketsService],
})
export class TicketsModule {}
```

- [ ] **Step 2: Add TicketsModule to AppModule imports**

In `apps/api/src/app.module.ts`, add this import at the top (after the `AnalyticsModule` import):

```typescript
import { TicketsModule } from './modules/tickets/tickets.module';
```

Then add `TicketsModule` to the `imports` array, after `AnalyticsModule`.

- [ ] **Step 3: Verify compilation**

Run:
```bash
cd apps/api && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/modules/tickets/ apps/api/src/app.module.ts
git commit -m "feat(support): wire TicketsModule into AppModule"
```

---

## Task 6: Ticket Message DTOs

**Files:**
- Create: `apps/api/src/modules/support-chat/dto/ticket-message.dto.ts`

- [ ] **Step 1: Create the DTO file**

Create `apps/api/src/modules/support-chat/dto/ticket-message.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  Max,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';

export class CreateTicketMessageDto {
  @ApiProperty({ minLength: 1, maxLength: 5000 })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  isInternal?: boolean;
}

export class MessageListQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(200)
  limit?: number;
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/modules/support-chat/
git commit -m "feat(support): add ticket message DTOs"
```

---

## Task 7: SupportChatService

**Files:**
- Create: `apps/api/src/modules/support-chat/support-chat.service.ts`

- [ ] **Step 1: Create the service file**

Create `apps/api/src/modules/support-chat/support-chat.service.ts`:

```typescript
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

const STAFF_ROLES = new Set([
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
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/modules/support-chat/
git commit -m "feat(support): add SupportChatService with message CRUD and internal-note filtering"
```

---

## Task 8: SupportChatController + Module + Wire into AppModule

**Files:**
- Create: `apps/api/src/modules/support-chat/support-chat.controller.ts`
- Create: `apps/api/src/modules/support-chat/support-chat.module.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create the controller file**

Create `apps/api/src/modules/support-chat/support-chat.controller.ts`:

```typescript
import {
  Controller,
  Post,
  Get,
  Param,
  Query,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SupportChatService } from './support-chat.service';
import { CreateTicketMessageDto, MessageListQueryDto } from './dto/ticket-message.dto';

interface AuthUser {
  id: string;
  tenantId: string | null;
  role: string;
}

@ApiTags('support')
@ApiBearerAuth()
@Controller('support/tickets/:ticketId/messages')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SupportChatController {
  constructor(private readonly chat: SupportChatService) {}

  @Post()
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.SUPPORT_AGENT,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Add a message to a ticket' })
  async addMessage(
    @Param('ticketId') ticketId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTicketMessageDto,
  ) {
    return { data: await this.chat.addMessage(ticketId, user, dto) };
  }

  @Get()
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.SUPPORT_AGENT,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'List messages for a ticket' })
  async listMessages(
    @Param('ticketId') ticketId: string,
    @CurrentUser() user: AuthUser,
    @Query() query: MessageListQueryDto,
  ) {
    const result = await this.chat.listMessages(ticketId, user, query);
    return { data: result.data, meta: { total: result.total } };
  }
}
```

- [ ] **Step 2: Create the module file**

Create `apps/api/src/modules/support-chat/support-chat.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { TicketsModule } from '../tickets/tickets.module';
import { SupportChatController } from './support-chat.controller';
import { SupportChatService } from './support-chat.service';

@Module({
  imports: [TicketsModule],
  controllers: [SupportChatController],
  providers: [SupportChatService],
})
export class SupportChatModule {}
```

- [ ] **Step 3: Add SupportChatModule to AppModule imports**

In `apps/api/src/app.module.ts`, add this import (after the `TicketsModule` import):

```typescript
import { SupportChatModule } from './modules/support-chat/support-chat.module';
```

Then add `SupportChatModule` to the `imports` array, after `TicketsModule`.

- [ ] **Step 4: Verify compilation**

Run:
```bash
cd apps/api && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/support-chat/ apps/api/src/app.module.ts
git commit -m "feat(support): add SupportChatModule with controller and wire into AppModule"
```

---

## Task 9: E2e Tests — Support Tickets

**Files:**
- Create: `apps/api/test/support-tickets.e2e-spec.ts`

- [ ] **Step 1: Create the test file**

Create `apps/api/test/support-tickets.e2e-spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { UserRole } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { JwtTokenService } from '../src/modules/auth/services/jwt-token.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Support Tickets (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let customerId: string;
  let agentToken: string;
  let agentId: string;
  let vendorOwnerToken: string;
  let vendorId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(new MockSmsAdapter())
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);
    const jwtService = app.get(JwtTokenService);

    // 1. Create tenant + admin via SaaS signup
    slug = `tickets-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Tickets Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create customer
    const customerUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        email: `cust+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Test Customer',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    customerId = customerUser.id;
    customerToken = await jwtService.signAccessToken({
      sub: customerUser.id,
      tenantId,
      role: UserRole.CUSTOMER,
      clientApp: 'customer-mobile',
    });

    // 3. Create support agent
    const agentUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.SUPPORT_AGENT,
        email: `agent+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Support Agent',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    agentId = agentUser.id;
    agentToken = await jwtService.signAccessToken({
      sub: agentUser.id,
      tenantId,
      role: UserRole.SUPPORT_AGENT,
      clientApp: 'admin-web',
    });

    // 4. Create vendor owner + vendor
    const voUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.VENDOR_OWNER,
        email: `vo+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Vendor Owner',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    const vendor = await prisma.vendor.create({
      data: {
        tenantId,
        nameEn: 'Test Vendor',
        nameAr: 'مطعم تجريبي',
        slug: `v-${slug}`,
        ownerId: voUser.id,
      },
    });
    vendorId = vendor.id;
    vendorOwnerToken = await jwtService.signAccessToken({
      sub: voUser.id,
      tenantId,
      role: UserRole.VENDOR_OWNER,
      clientApp: 'admin-web',
    });
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.ticketMessage.deleteMany({
        where: { ticket: { tenantId } },
      });
      await prisma.supportTicket.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  // ── Create Ticket ──

  let ticketId: string;

  it('POST /support/tickets — customer creates ticket → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'My order is late',
        description: 'I placed an order 2 hours ago and it has not arrived yet.',
        category: 'ORDER_ISSUE',
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      ticketNumber: 'TKT-00001',
      status: 'OPEN',
      priority: 'MEDIUM',
      category: 'ORDER_ISSUE',
      createdById: customerId,
    });

    ticketId = res.body.data.id;
  });

  it('POST /support/tickets — missing subject → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        description: 'No subject provided in this ticket request body.',
        category: 'OTHER',
      })
      .expect(400);
  });

  it('POST /support/tickets — vendor-linked ticket → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'Vendor issue with my food',
        description: 'The food I received was cold and not as described.',
        category: 'ORDER_ISSUE',
        vendorId,
      })
      .expect(201);

    expect(res.body.data.vendorId).toBe(vendorId);
  });

  // ── List Tickets ──

  it('GET /support/tickets — customer sees only own tickets → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(2);
    expect(res.body.meta.total).toBe(2);
  });

  it('GET /support/tickets — admin sees all tickets → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
  });

  it('GET /support/tickets — vendor owner sees vendor-related tickets → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].vendorId).toBe(vendorId);
  });

  it('GET /support/tickets?status=OPEN — filter by status → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/support/tickets?status=OPEN')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.every((t: { status: string }) => t.status === 'OPEN')).toBe(true);
  });

  // ── Get Ticket Detail ──

  it('GET /support/tickets/:id — customer gets own ticket → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(ticketId);
  });

  it('GET /support/tickets/:id — agent gets ticket → 200', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);
  });

  // ── Assign Ticket ──

  it('PATCH /support/tickets/:id/assign — agent assigns to self → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/assign`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ assignedToId: agentId })
      .expect(200);

    expect(res.body.data.status).toBe('IN_PROGRESS');
    expect(res.body.data.assignedToId).toBe(agentId);
  });

  it('PATCH /support/tickets/:id/assign — customer cannot assign → 403', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/assign`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ assignedToId: agentId })
      .expect(403);
  });

  // ── Escalate Ticket ──

  it('PATCH /support/tickets/:id/escalate — agent escalates → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/escalate`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('ESCALATED');
    expect(res.body.data.escalatedAt).not.toBeNull();
  });

  // ── Resolve Ticket ──

  it('PATCH /support/tickets/:id/resolve — admin resolves escalated ticket → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/resolve`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('RESOLVED');
    expect(res.body.data.resolvedAt).not.toBeNull();
  });

  // ── Close Ticket ──

  it('PATCH /support/tickets/:id/close — creator closes resolved ticket → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/close`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('CLOSED');
    expect(res.body.data.closedAt).not.toBeNull();
  });

  // ── Invalid Transitions ──

  it('PATCH /support/tickets/:id/resolve — resolve closed ticket → 400', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/resolve`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  // ── Priority Update ──

  let openTicketId: string;

  it('POST /support/tickets — create another for priority test → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'Priority test ticket here',
        description: 'This ticket will be used to test priority update.',
        category: 'APP_BUG',
        priority: 'LOW',
      })
      .expect(201);

    openTicketId = res.body.data.id;
    expect(res.body.data.priority).toBe('LOW');
  });

  it('PATCH /support/tickets/:id/priority — agent updates priority → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${openTicketId}/priority`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ priority: 'HIGH' })
      .expect(200);

    expect(res.body.data.priority).toBe('HIGH');
  });

  // ── Auth ──

  it('POST /support/tickets — 401 without auth', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .send({
        subject: 'Should fail auth check',
        description: 'No auth header provided in this request.',
        category: 'OTHER',
      })
      .expect(401);
  });
});
```

- [ ] **Step 2: Run the test**

Run:
```bash
cd apps/api && npx vitest run test/support-tickets.e2e-spec.ts --no-file-parallelism
```

Expected: All tests pass.

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/support-tickets.e2e-spec.ts
git commit -m "test(support): add e2e tests for ticket lifecycle"
```

---

## Task 10: E2e Tests — Support Chat

**Files:**
- Create: `apps/api/test/support-chat.e2e-spec.ts`

- [ ] **Step 1: Create the test file**

Create `apps/api/test/support-chat.e2e-spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { UserRole } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { JwtTokenService } from '../src/modules/auth/services/jwt-token.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Support Chat (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let agentToken: string;
  let agentId: string;
  let ticketId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(new MockSmsAdapter())
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);
    const jwtService = app.get(JwtTokenService);

    // 1. Create tenant + admin
    slug = `chat-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Chat Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create customer
    const customerUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        email: `cust+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Chat Customer',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    customerToken = await jwtService.signAccessToken({
      sub: customerUser.id,
      tenantId,
      role: UserRole.CUSTOMER,
      clientApp: 'customer-mobile',
    });

    // 3. Create support agent
    const agentUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.SUPPORT_AGENT,
        email: `agent+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Chat Agent',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    agentId = agentUser.id;
    agentToken = await jwtService.signAccessToken({
      sub: agentUser.id,
      tenantId,
      role: UserRole.SUPPORT_AGENT,
      clientApp: 'admin-web',
    });

    // 4. Create a ticket
    const ticketRes = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'Chat test ticket here',
        description: 'This ticket is used to test the chat message flow.',
        category: 'ACCOUNT_ISSUE',
      })
      .expect(201);

    ticketId = ticketRes.body.data.id;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.ticketMessage.deleteMany({
        where: { ticket: { tenantId } },
      });
      await prisma.supportTicket.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  // ── Post Messages ──

  it('POST /support/tickets/:id/messages — customer posts message → 201', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Hello, I need help with my account.' })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      body: 'Hello, I need help with my account.',
      isInternal: false,
      ticketId,
    });
  });

  it('POST /support/tickets/:id/messages — agent posts + auto-transition to IN_PROGRESS → 201', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ body: 'Hi! I am looking into your issue now.' })
      .expect(201);

    expect(res.body.data.isInternal).toBe(false);

    // Verify ticket auto-transitioned to IN_PROGRESS
    const ticketRes = await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);

    expect(ticketRes.body.data.status).toBe('IN_PROGRESS');
  });

  // ── Internal Notes ──

  it('POST /support/tickets/:id/messages — agent posts internal note → 201', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ body: 'Internal: checking billing system.', isInternal: true })
      .expect(201);

    expect(res.body.data.isInternal).toBe(true);
  });

  it('POST /support/tickets/:id/messages — customer cannot post internal note → 403', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Trying internal', isInternal: true })
      .expect(403);
  });

  // ── List Messages ──

  it('GET /support/tickets/:id/messages — agent sees all messages including internal → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(3);
    expect(res.body.meta.total).toBe(3);
    expect(res.body.data.some((m: { isInternal: boolean }) => m.isInternal)).toBe(true);
  });

  it('GET /support/tickets/:id/messages — customer does NOT see internal messages → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data.every((m: { isInternal: boolean }) => !m.isInternal)).toBe(true);
  });

  // ── Closed Ticket ──

  it('POST /support/tickets/:id/messages — cannot post to closed ticket → 400', async () => {
    // Resolve then close the ticket
    await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/resolve`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/close`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Trying to post after close.' })
      .expect(400);
  });

  // ── Auth ──

  it('GET /support/tickets/:id/messages — 401 without auth', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .expect(401);
  });
});
```

- [ ] **Step 2: Run the test**

Run:
```bash
cd apps/api && npx vitest run test/support-chat.e2e-spec.ts --no-file-parallelism
```

Expected: All tests pass.

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/support-chat.e2e-spec.ts
git commit -m "test(support): add e2e tests for ticket message threads"
```

---

## Task 11: Run Full Test Suite

- [ ] **Step 1: Run all tests to check for regressions**

Run:
```bash
cd apps/api && npx vitest run --no-file-parallelism
```

Expected: All tests pass (existing 457 + new support tests).

- [ ] **Step 2: Fix any failures**

If any existing tests fail, investigate and fix. The new schema models and relations should not affect existing code — only new relation fields on User, Order, and Vendor were added.

- [ ] **Step 3: Final commit if fixes needed**

Only if fixes were required:
```bash
git add -A
git commit -m "fix(support): resolve test regressions from schema changes"
```

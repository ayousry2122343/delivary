# Support Module Design

Phase 7, sub-project 3 of 4. Two modules: **TicketsModule** (ticket lifecycle) and **SupportChatModule** (message thread per ticket).

## Data Model

### New Enums

```prisma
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
```

### SupportTicket

```prisma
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
```

### TicketMessage

```prisma
model TicketMessage {
  id         String        @id @default(cuid())
  ticketId   String
  senderId   String
  body       String
  isInternal Boolean       @default(false)
  createdAt  DateTime      @default(now())

  ticket     SupportTicket @relation(fields: [ticketId], references: [id], onDelete: Cascade)
  sender     User          @relation(fields: [senderId], references: [id], onDelete: Restrict)

  @@index([ticketId, createdAt])
  @@map("ticket_messages")
}
```

### Relation additions to existing models

- `User`: add `ticketsCreated SupportTicket[] @relation("ticketsCreated")`, `ticketsAssigned SupportTicket[] @relation("ticketsAssigned")`, `ticketsEscalated SupportTicket[] @relation("ticketsEscalated")`, `ticketMessages TicketMessage[]`
- `Order`: add `tickets SupportTicket[]`
- `Vendor`: add `tickets SupportTicket[]`

## TicketsModule

Location: `src/modules/tickets/`

Files: `tickets.module.ts`, `tickets.controller.ts`, `tickets.service.ts`, `dto/ticket.dto.ts`

### Endpoints

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| POST | `/support/tickets` | CUSTOMER, DRIVER, VENDOR_OWNER | Create ticket |
| GET | `/support/tickets` | All authenticated | List tickets (role-filtered) |
| GET | `/support/tickets/:id` | Owner, assigned agent, admin | Get ticket detail |
| PATCH | `/support/tickets/:id/assign` | TENANT_ADMIN, SUPPORT_AGENT | Assign ticket |
| PATCH | `/support/tickets/:id/escalate` | SUPPORT_AGENT | Escalate ticket |
| PATCH | `/support/tickets/:id/resolve` | TENANT_ADMIN, SUPPORT_AGENT | Resolve ticket |
| PATCH | `/support/tickets/:id/close` | TENANT_ADMIN, SUPPORT_AGENT, creator | Close ticket |
| PATCH | `/support/tickets/:id/priority` | TENANT_ADMIN, SUPPORT_AGENT | Update priority |

### Ticket Number Generation

Sequential per tenant: `TKT-00001`, `TKT-00002`, etc. Generated inside a transaction using `SELECT COUNT(*) + 1` from tickets for that tenant, formatted with 5-digit zero-padding. Uniqueness enforced by `@@unique([tenantId, ticketNumber])` — on rare collision, retry once.

### Status Transitions

```
OPEN        -> IN_PROGRESS  (assign)
OPEN        -> ESCALATED    (escalate)
OPEN        -> CLOSED       (close - e.g. duplicate)
IN_PROGRESS -> ESCALATED    (escalate)
IN_PROGRESS -> RESOLVED     (resolve)
ESCALATED   -> IN_PROGRESS  (assign after escalation)
ESCALATED   -> RESOLVED     (resolve)
RESOLVED    -> CLOSED       (close)
```

Invalid transitions return 400 Bad Request.

### Role-Based Visibility (GET /support/tickets)

- **CUSTOMER / DRIVER**: only tickets where `createdById = user.id`
- **VENDOR_OWNER**: tickets where `vendorId` matches their vendor (looked up from DB via `ownerId`)
- **SUPPORT_AGENT**: all tenant tickets; query param `?assignedToMe=true` for own assignments
- **TENANT_ADMIN / PLATFORM_SUPER_ADMIN**: all tenant tickets

### Query Filters

`status`, `priority`, `category`, `assignedToMe` (boolean), `page`, `limit` (defaults: page=1, limit=20).

### Access Control for Single Ticket (GET :id, PATCH actions)

Ticket is accessible if any of:
- User is the ticket creator
- User is the assigned agent
- User is TENANT_ADMIN or PLATFORM_SUPER_ADMIN
- User is VENDOR_OWNER and ticket's vendorId matches their vendor

Otherwise, 403 Forbidden.

### Create Ticket Logic

1. Validate `orderId` if provided: order must exist in tenant, order must belong to the creating user
2. If `orderId` provided, auto-populate `vendorId` from the order
3. If no `orderId` but `vendorId` provided, validate vendor exists in tenant
4. Generate `ticketNumber`
5. Create ticket with status OPEN
6. `logAudit('SupportTicket', AuditAction.CREATE, ticket.id)`

### Assign Logic

1. Validate target user exists, is in same tenant, has role SUPPORT_AGENT or TENANT_ADMIN
2. Set `assignedToId`, transition status to IN_PROGRESS (or keep ESCALATED -> IN_PROGRESS)
3. `logAudit('SupportTicket', AuditAction.UPDATE, ticket.id)`

### Escalate Logic

1. Set `escalatedToId` (optional - specific admin, or null for any admin)
2. Set `escalatedAt`, transition status to ESCALATED
3. `logAudit('SupportTicket', AuditAction.UPDATE, ticket.id)`

### Resolve/Close Logic

- Resolve: set `resolvedAt`, status to RESOLVED
- Close: set `closedAt`, status to CLOSED
- Both: `logAudit('SupportTicket', AuditAction.UPDATE, ticket.id)`

## SupportChatModule

Location: `src/modules/support-chat/`

Files: `support-chat.module.ts`, `support-chat.controller.ts`, `support-chat.service.ts`, `dto/ticket-message.dto.ts`

Imports `TicketsModule` to use `TicketsService` for ticket existence and access checks.

### Endpoints

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| POST | `/support/tickets/:ticketId/messages` | Ticket creator, assigned agent, admin | Add message |
| GET | `/support/tickets/:ticketId/messages` | Ticket creator, assigned agent, admin | List messages (paginated) |

### Access Control

Same as single-ticket access from TicketsModule. `TicketsService.findOneWithAccessCheck(ticketId, user)` is reused.

### Internal Messages

- `isInternal` flag on messages: only visible to SUPPORT_AGENT, TENANT_ADMIN, PLATFORM_SUPER_ADMIN
- Customers/drivers/vendor owners never see internal messages
- Only agents/admins can create internal messages

### Message Pagination

`page`, `limit` query params. Messages ordered by `createdAt ASC`. Default limit=50.

### Posting a Message

1. Verify ticket exists and user has access
2. Verify ticket is not CLOSED (cannot add messages to closed tickets)
3. If `isInternal=true`, verify sender is agent/admin
4. Create message
5. If ticket is OPEN and sender is agent/admin, auto-transition to IN_PROGRESS

## DTOs

### CreateTicketDto
- `subject`: string, required, 5-200 chars
- `description`: string, required, 10-2000 chars
- `category`: TicketCategory enum, required
- `priority`: TicketPriority enum, optional (default MEDIUM)
- `orderId`: string, optional (cuid)
- `vendorId`: string, optional (cuid, ignored if orderId provided)

### TicketListQueryDto
- `status`: TicketStatus, optional
- `priority`: TicketPriority, optional
- `category`: TicketCategory, optional
- `assignedToMe`: boolean, optional
- `page`: number, optional, default 1
- `limit`: number, optional, default 20

### AssignTicketDto
- `assignedToId`: string, required (cuid)

### UpdatePriorityDto
- `priority`: TicketPriority, required

### CreateTicketMessageDto
- `body`: string, required, 1-5000 chars
- `isInternal`: boolean, optional, default false

### MessageListQueryDto
- `page`: number, optional, default 1
- `limit`: number, optional, default 50

## Testing Strategy

### E2e Tests (2 test files)

**`test/support-tickets.e2e-spec.ts`:**
- Create ticket (customer, with and without orderId)
- List tickets (customer sees own, vendor sees vendor-related, admin sees all)
- Get ticket detail (access control)
- Assign ticket
- Escalate ticket
- Resolve and close ticket
- Invalid status transitions return 400
- Unauthorized access returns 403

**`test/support-chat.e2e-spec.ts`:**
- Post message to ticket
- List messages (pagination)
- Internal message visibility (customer doesn't see internal notes)
- Cannot post to closed ticket
- Access control on messages

### Unit Tests

- `TicketsService`: status transition validation, ticket number generation, role-based filtering
- `SupportChatService`: internal message filtering, auto-transition on agent reply

## Wiring

- Add `TicketsModule` and `SupportChatModule` to `AppModule.imports`
- Add new models and enums to `prisma/schema.prisma`
- Add relation fields to User, Order, Vendor models
- Run `prisma migrate dev` to generate migration

## Audit Logging

All ticket lifecycle events logged via `PrismaService.logAudit()`:
- Ticket created, assigned, escalated, resolved, closed
- Uses existing `AuditAction.CREATE` and `AuditAction.UPDATE`

# Corporate Module Design Spec

**Module:** Corporate (Phase 8, Sub-project 3)
**Date:** 2026-05-09
**Status:** Approved

## Overview

Corporate accounts enable businesses to set up company accounts with department-based billing, employee ordering, spending limits, vendor restrictions, and usage reporting. Orders placed on a corporate tab are post-paid and invoiced monthly.

## Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Auth model | Membership table (no new UserRole) | Users keep CUSTOMER role; CorporateMembership links them with role (ADMIN/MEMBER). A user can order personally or on corporate tab. |
| Billing | Post-paid invoice only | Monthly consolidated invoices with payment terms (NET-15/30/60). No pre-loaded wallet. |
| Spending limits | Hard rejection | Orders exceeding limits are rejected with a clear error. No approval workflow. |
| Reporting | On-demand aggregation | Real-time aggregation queries. No cron snapshots — corporate volumes don't warrant it. |
| Vendor restrictions | ALLOW/DENY list | CorporateVendorRule model. Checked during order creation. |
| Employee linking | Invite + manual link | Invite by email/phone with auto-match on login, plus manual link by userId. |
| Architecture | Single module, multiple services | One CorporateModule with 7 domain services. Mirrors QuickCommerce pattern. |

## Data Models

### New Enums

```prisma
enum CorporateAccountStatus {
  ACTIVE
  SUSPENDED
  CLOSED
}

enum CorporateMemberRole {
  ADMIN
  MEMBER
}

enum CorporateMemberStatus {
  INVITED
  ACTIVE
  SUSPENDED
  REMOVED
}

enum PaymentTerms {
  NET_15
  NET_30
  NET_60
}

enum CorporateInvoiceStatus {
  DRAFT
  ISSUED
  PAID
  OVERDUE
  VOIDED
}

enum VendorRuleType {
  ALLOW
  DENY
}

enum SpendingPeriod {
  DAILY
  WEEKLY
  MONTHLY
}
```

### New Models (8)

```prisma
model CorporateAccount {
  id                 String                  @id @default(cuid())
  tenantId           String
  name               String
  registrationNumber String?
  billingEmail       String
  billingPhone       String?
  contactPerson      String
  contactEmail       String
  contactPhone       String?
  paymentTerms       PaymentTerms            @default(NET_30)
  status             CorporateAccountStatus  @default(ACTIVE)
  monthlyBudgetCap   Decimal?                @db.Decimal(12, 2)
  perOrderMaxAmount  Decimal?                @db.Decimal(10, 2)
  currency           String                  @default("EGP")
  createdAt          DateTime                @default(now())
  updatedAt          DateTime                @updatedAt

  departments  CorporateDepartment[]
  members      CorporateMembership[]
  orderTags    CorporateOrderTag[]
  invoices     CorporateInvoice[]
  vendorRules  CorporateVendorRule[]

  @@index([tenantId, status])
  @@map("corporate_accounts")
}

model CorporateDepartment {
  id                 String            @id @default(cuid())
  corporateAccountId String
  name               String
  code               String
  monthlyBudget      Decimal?          @db.Decimal(12, 2)
  isActive           Boolean           @default(true)
  createdAt          DateTime          @default(now())
  updatedAt          DateTime          @updatedAt

  account    CorporateAccount      @relation(fields: [corporateAccountId], references: [id], onDelete: Cascade)
  members    CorporateMembership[]
  orderTags  CorporateOrderTag[]

  @@unique([corporateAccountId, code])
  @@map("corporate_departments")
}

model CorporateMembership {
  id                   String                @id @default(cuid())
  corporateAccountId   String
  departmentId         String?
  userId               String?
  role                 CorporateMemberRole   @default(MEMBER)
  status               CorporateMemberStatus @default(INVITED)
  inviteEmail          String?
  invitePhone          String?
  dailySpendingLimit   Decimal?              @db.Decimal(10, 2)
  weeklySpendingLimit  Decimal?              @db.Decimal(10, 2)
  monthlySpendingLimit Decimal?              @db.Decimal(10, 2)
  invitedAt            DateTime              @default(now())
  joinedAt             DateTime?
  createdAt            DateTime              @default(now())
  updatedAt            DateTime              @updatedAt

  account          CorporateAccount       @relation(fields: [corporateAccountId], references: [id], onDelete: Cascade)
  department       CorporateDepartment?   @relation(fields: [departmentId], references: [id], onDelete: SetNull)
  user             User?                  @relation(fields: [userId], references: [id], onDelete: SetNull)
  spendingRecords  CorporateSpendingRecord[]
  orderTags        CorporateOrderTag[]

  @@index([corporateAccountId, status])
  @@index([userId])
  @@index([inviteEmail])
  @@index([invitePhone])
  @@map("corporate_memberships")
}

model CorporateOrderTag {
  id                 String   @id @default(cuid())
  orderId            String   @unique
  corporateAccountId String
  departmentId       String?
  membershipId       String
  costCenter         String?
  createdAt          DateTime @default(now())

  order      Order                @relation(fields: [orderId], references: [id], onDelete: Cascade)
  account    CorporateAccount     @relation(fields: [corporateAccountId], references: [id], onDelete: Cascade)
  department CorporateDepartment? @relation(fields: [departmentId], references: [id], onDelete: SetNull)
  membership CorporateMembership  @relation(fields: [membershipId], references: [id], onDelete: Cascade)

  @@index([corporateAccountId, createdAt])
  @@map("corporate_order_tags")
}

model CorporateSpendingRecord {
  id           String         @id @default(cuid())
  membershipId String
  period       SpendingPeriod
  periodKey    String
  totalSpent   Decimal        @default(0) @db.Decimal(12, 2)
  updatedAt    DateTime       @updatedAt

  membership CorporateMembership @relation(fields: [membershipId], references: [id], onDelete: Cascade)

  @@unique([membershipId, period, periodKey])
  @@map("corporate_spending_records")
}

model CorporateInvoice {
  id                 String                  @id @default(cuid())
  corporateAccountId String
  invoiceNumber      String                  @unique
  periodStart        DateTime
  periodEnd          DateTime
  status             CorporateInvoiceStatus  @default(DRAFT)
  subtotal           Decimal                 @db.Decimal(12, 2)
  tax                Decimal                 @db.Decimal(12, 2)
  total              Decimal                 @db.Decimal(12, 2)
  currency           String                  @default("EGP")
  issuedAt           DateTime?
  dueAt              DateTime?
  paidAt             DateTime?
  lineItemsJson      Json                    @default("[]")
  createdAt          DateTime                @default(now())

  account   CorporateAccount          @relation(fields: [corporateAccountId], references: [id], onDelete: Cascade)
  lineItems CorporateInvoiceLineItem[]

  @@index([corporateAccountId, status])
  @@map("corporate_invoices")
}

model CorporateInvoiceLineItem {
  id             String   @id @default(cuid())
  invoiceId      String
  orderId        String
  departmentName String?
  description    String
  amount         Decimal  @db.Decimal(10, 2)
  createdAt      DateTime @default(now())

  invoice CorporateInvoice @relation(fields: [invoiceId], references: [id], onDelete: Cascade)

  @@index([invoiceId])
  @@map("corporate_invoice_line_items")
}

model CorporateVendorRule {
  id                 String         @id @default(cuid())
  corporateAccountId String
  vendorId           String
  ruleType           VendorRuleType
  createdAt          DateTime       @default(now())

  account CorporateAccount @relation(fields: [corporateAccountId], references: [id], onDelete: Cascade)
  vendor  Vendor           @relation(fields: [vendorId], references: [id], onDelete: Cascade)

  @@unique([corporateAccountId, vendorId])
  @@map("corporate_vendor_rules")
}
```

### Schema Extensions to Existing Models

**Order** — add relation (no new columns):
```prisma
corporateTag CorporateOrderTag?
```

**User** — add relation:
```prisma
corporateMemberships CorporateMembership[]
```

**Vendor** — add relation:
```prisma
corporateVendorRules CorporateVendorRule[]
```

## Module Structure

```
src/modules/corporate/
├── corporate.module.ts
├── corporate.controller.ts
├── services/
│   ├── corporate-accounts.service.ts
│   ├── corporate-departments.service.ts
│   ├── corporate-members.service.ts
│   ├── corporate-orders.service.ts
│   ├── corporate-invoices.service.ts
│   ├── corporate-reports.service.ts
│   └── corporate-vendor-rules.service.ts
└── dto/
    ├── corporate-account.dto.ts
    ├── corporate-department.dto.ts
    ├── corporate-member.dto.ts
    ├── corporate-order.dto.ts
    ├── corporate-invoice.dto.ts
    ├── corporate-report.dto.ts
    └── corporate-vendor-rule.dto.ts
```

## API Endpoints

### Corporate Accounts (`/corporate/accounts`)

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/corporate/accounts` | TENANT_ADMIN | Create corporate account |
| GET | `/corporate/accounts` | TENANT_ADMIN | List all (paginated, filter by status) |
| GET | `/corporate/accounts/:id` | TENANT_ADMIN, CORP_ADMIN | Get account details |
| PATCH | `/corporate/accounts/:id` | TENANT_ADMIN | Update account |
| PATCH | `/corporate/accounts/:id/status` | TENANT_ADMIN | Change status |

### Departments (`/corporate/accounts/:accountId/departments`)

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `.../departments` | TENANT_ADMIN, CORP_ADMIN | Create department |
| GET | `.../departments` | TENANT_ADMIN, CORP_ADMIN | List departments |
| PATCH | `.../departments/:deptId` | TENANT_ADMIN, CORP_ADMIN | Update department |
| DELETE | `.../departments/:deptId` | TENANT_ADMIN, CORP_ADMIN | Deactivate department |

### Members (`/corporate/accounts/:accountId/members`)

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `.../members/invite` | TENANT_ADMIN, CORP_ADMIN | Invite by email/phone |
| POST | `.../members/link` | TENANT_ADMIN, CORP_ADMIN | Link existing user by userId |
| GET | `.../members` | TENANT_ADMIN, CORP_ADMIN | List members |
| PATCH | `.../members/:memberId` | TENANT_ADMIN, CORP_ADMIN | Update member |
| PATCH | `.../members/:memberId/status` | TENANT_ADMIN, CORP_ADMIN | Suspend/remove |
| POST | `/corporate/accept-invite` | CUSTOMER | Accept pending invite |

### Invoices (`/corporate/accounts/:accountId/invoices`)

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `.../invoices/generate` | TENANT_ADMIN | Generate monthly invoice |
| GET | `.../invoices` | TENANT_ADMIN, CORP_ADMIN | List invoices |
| GET | `.../invoices/:invoiceId` | TENANT_ADMIN, CORP_ADMIN | Invoice detail |
| PATCH | `.../invoices/:invoiceId/status` | TENANT_ADMIN | Mark ISSUED/PAID/VOIDED |
| GET | `.../invoices/:invoiceId/statement` | TENANT_ADMIN, CORP_ADMIN | JSON statement |

### Reports (`/corporate/accounts/:accountId/reports`)

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `.../reports/spending` | TENANT_ADMIN, CORP_ADMIN | Spending by dept/employee/vendor/time |
| GET | `.../reports/budget-utilization` | TENANT_ADMIN, CORP_ADMIN | Budget vs actual per dept |
| GET | `.../reports/top-items` | TENANT_ADMIN, CORP_ADMIN | Most-ordered products/vendors |
| GET | `.../reports/export` | TENANT_ADMIN, CORP_ADMIN | CSV export |

### Vendor Rules (`/corporate/accounts/:accountId/vendor-rules`)

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `.../vendor-rules` | TENANT_ADMIN, CORP_ADMIN | Add ALLOW/DENY rule |
| GET | `.../vendor-rules` | TENANT_ADMIN, CORP_ADMIN | List rules |
| DELETE | `.../vendor-rules/:ruleId` | TENANT_ADMIN, CORP_ADMIN | Remove rule |

## Authorization Model

No new UserRole enum values. "CORP_ADMIN" is checked at service level:

```typescript
private async requireCorpAdmin(accountId: string, userId: string): Promise<CorporateMembership> {
  const membership = await this.prisma.corporateMembership.findFirst({
    where: { corporateAccountId: accountId, userId, role: 'ADMIN', status: 'ACTIVE' },
  });
  if (!membership) throw new ForbiddenException('Not a corporate admin for this account');
  return membership;
}
```

Endpoints use `@Roles('TENANT_ADMIN', 'CUSTOMER')` — TENANT_ADMIN always passes; CUSTOMER users are checked for corporate admin membership at service level.

## OrdersService Integration

### CreateOrderDto Extension

Add optional fields to existing `CreateOrderDto`:
- `corporateAccountId?: string`
- `departmentId?: string`
- `costCenter?: string`

### Order Creation Flow (when corporateAccountId provided)

1. `CorporateOrdersService.validateCorporateOrder(userId, corporateAccountId, departmentId, orderTotal, vendorId)`:
   - Verify corporate account status = ACTIVE
   - Verify user has active membership
   - Check vendor against CorporateVendorRule (if DENY rules exist → reject if vendor in deny list; if ALLOW rules exist → reject if vendor NOT in allow list; no rules → all vendors allowed)
   - Check `perOrderMaxAmount` on corporate account
   - Check daily/weekly/monthly spending limits on membership via CorporateSpendingRecord
   - Check department `monthlyBudget` (sum of CorporateOrderTag amounts for dept this month)
   - Check corporate `monthlyBudgetCap` (sum of all CorporateOrderTag amounts this month)
2. After order creation: `recordCorporateSpending()` — upsert CorporateSpendingRecord for all periods, create CorporateOrderTag
3. On cancel/refund: `reverseCorporateSpending()` — decrement spending records, keep CorporateOrderTag for audit

### Vendor Rule Logic

```
If DENY rules exist for this corporate:
  → reject if vendor is in the DENY list
If ALLOW rules exist for this corporate:
  → reject if vendor is NOT in the ALLOW list
If no rules exist:
  → all vendors allowed
ALLOW and DENY rules are mutually exclusive per corporate account (enforced at creation time)
```

## Spending Period Keys

| Period | Key Format | Example |
|--------|-----------|---------|
| DAILY | `YYYY-MM-DD` | `2026-05-09` |
| WEEKLY | `YYYY-Www` | `2026-W19` |
| MONTHLY | `YYYY-MM` | `2026-05` |

Period keys are generated from the order's `createdAt` timestamp using standard ISO week numbering.

## Invoice Generation

`CorporateInvoicesService.generateInvoice(accountId, periodStart, periodEnd)`:

1. Find all CorporateOrderTag records for the account in the period where order status is DELIVERED
2. Group by department
3. Create CorporateInvoiceLineItem per order
4. Sum subtotals, apply tax rate from account currency
5. Calculate due date from `paymentTerms` offset from `issuedAt`
6. Create CorporateInvoice with status DRAFT
7. `lineItemsJson` stores department-level summary for quick rendering

Invoice number format: `CINV-{YYYY}-{MM}-{sequential 4-digit}`

## Error Responses

| Scenario | Status | Message |
|----------|--------|---------|
| Order without active membership | 403 | "Not an active member of this corporate account" |
| Order exceeds per-order max | 400 | "Order amount (X) exceeds corporate per-order limit (Y)" |
| Daily limit exceeded | 400 | "Daily spending limit exceeded. Remaining: X" |
| Weekly limit exceeded | 400 | "Weekly spending limit exceeded. Remaining: X" |
| Monthly limit exceeded | 400 | "Monthly spending limit exceeded. Remaining: X" |
| Department budget exceeded | 400 | "Department monthly budget exceeded. Remaining: X" |
| Corporate budget cap exceeded | 400 | "Corporate monthly budget cap exceeded. Remaining: X" |
| Vendor denied | 400 | "Vendor not allowed for this corporate account" |
| Vendor not in allow list | 400 | "Vendor not in corporate allowed vendors list" |
| Corporate account suspended | 400 | "Corporate account is suspended" |
| Invite to existing member | 409 | "User is already a member of this corporate account" |
| Generate invoice for empty period | 400 | "No delivered orders found in this period" |

## Testing Strategy

### Test Files (7)

| File | Est. Tests | Focus |
|------|-----------|-------|
| `corporate-accounts.e2e-spec.ts` | ~8 | Account CRUD, status lifecycle, tenant scoping |
| `corporate-departments.e2e-spec.ts` | ~6 | Department CRUD, budget, deactivation, unique code |
| `corporate-members.e2e-spec.ts` | ~10 | Invite by email/phone, manual link, accept-invite auto-match, suspend/remove, duplicate detection |
| `corporate-orders.e2e-spec.ts` | ~12 | Corporate order placement, all spending limit types, vendor rules (ALLOW/DENY), cancel reversal |
| `corporate-invoices.e2e-spec.ts` | ~6 | Generate from delivered orders, line items, status transitions, statement, empty period |
| `corporate-reports.e2e-spec.ts` | ~5 | Spending aggregations by dept/employee/vendor, budget utilization, CSV format |
| `corporate-vendor-rules.e2e-spec.ts` | ~4 | ALLOW/DENY CRUD, mutual exclusivity, enforcement |

**Estimated total: ~51 tests**

### Test Setup

Corporate tests need a full order flow setup: tenant → user → vendor → branch → zone → product → cart → order. The test helper chain from existing e2e tests is reused. Additional setup:
- Create a CorporateAccount
- Create departments
- Invite/link members with spending limits
- Place orders on corporate tab to test limits

## Notifications Integration

- **Budget alert**: When spending reaches 80% of any limit → notify member + corporate admins
- **Invoice generated**: Notify corporate admins + billing email
- **Invite sent**: Notify invited user (if they have an account)
- **Account suspended**: Notify all active members

All via existing `NotificationsService` (global module, no import needed).

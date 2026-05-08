# Corporate Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add corporate accounts with department billing, employee membership, spending limits, vendor restrictions, invoicing, and reporting to the Delivary platform.

**Architecture:** Single `CorporateModule` with 7 domain services (accounts, departments, members, orders, invoices, reports, vendor-rules) and one controller. Integrates with `OrdersService` via a `CorporateOrdersService` that validates spending limits and records corporate spending. Post-paid invoicing only, hard spending limit enforcement (no approval workflow), on-demand reporting.

**Tech Stack:** NestJS 11, Prisma 6 (PostgreSQL 16), TypeScript 5.9, Vitest + supertest for e2e tests.

**Spec:** `docs/superpowers/specs/2026-05-09-corporate-module-design.md`

---

## File Map

### New Files

| File | Responsibility |
|------|---------------|
| `src/modules/corporate/corporate.module.ts` | Module registration, exports `CorporateOrdersService` |
| `src/modules/corporate/corporate.controller.ts` | All corporate endpoints (~25 routes) |
| `src/modules/corporate/services/corporate-accounts.service.ts` | Account CRUD, status lifecycle |
| `src/modules/corporate/services/corporate-departments.service.ts` | Department CRUD, budget, deactivation |
| `src/modules/corporate/services/corporate-members.service.ts` | Invite, manual link, accept-invite, suspend/remove |
| `src/modules/corporate/services/corporate-orders.service.ts` | Spending validation, spending record tracking, reversal |
| `src/modules/corporate/services/corporate-invoices.service.ts` | Invoice generation, status transitions, statements |
| `src/modules/corporate/services/corporate-reports.service.ts` | Spending aggregations, budget utilization, CSV export |
| `src/modules/corporate/services/corporate-vendor-rules.service.ts` | ALLOW/DENY rule CRUD, enforcement logic |
| `src/modules/corporate/dto/corporate-account.dto.ts` | Account create/update/query/response DTOs |
| `src/modules/corporate/dto/corporate-department.dto.ts` | Department create/update/response DTOs |
| `src/modules/corporate/dto/corporate-member.dto.ts` | Invite/link/update/accept/response DTOs |
| `src/modules/corporate/dto/corporate-invoice.dto.ts` | Invoice generate/query/response DTOs |
| `src/modules/corporate/dto/corporate-report.dto.ts` | Report query DTOs |
| `src/modules/corporate/dto/corporate-vendor-rule.dto.ts` | Vendor rule create/response DTOs |
| `test/corporate-accounts.e2e-spec.ts` | Account CRUD e2e tests |
| `test/corporate-departments.e2e-spec.ts` | Department CRUD e2e tests |
| `test/corporate-members.e2e-spec.ts` | Membership e2e tests |
| `test/corporate-orders.e2e-spec.ts` | Corporate order + spending limit tests |
| `test/corporate-invoices.e2e-spec.ts` | Invoice generation + statement tests |
| `test/corporate-reports.e2e-spec.ts` | Reports + CSV export tests |
| `test/corporate-vendor-rules.e2e-spec.ts` | Vendor rule CRUD + enforcement tests |

### Modified Files

| File | Change |
|------|--------|
| `prisma/schema.prisma` | Add 8 new models, 7 enums, relations on User/Order/Vendor |
| `src/modules/orders/dto/order.dto.ts` | Add `corporateAccountId?`, `departmentId?`, `costCenter?` to `CreateOrderDto` |
| `src/modules/orders/orders.service.ts` | Import + inject `CorporateOrdersService`, call in `createFromCart` and cancel/refund flows |
| `src/modules/orders/orders.module.ts` | Import `CorporateModule` |
| `src/app.module.ts` | Register `CorporateModule` |

---

## Task 1: Schema — Add Corporate Models and Enums

**Files:**
- Modify: `apps/api/prisma/schema.prisma`

- [ ] **Step 1: Add enums after QuickCommerce section (line 1767)**

Append to end of `schema.prisma`:

```prisma
// ───────────────────────────── Corporate ─────────────────────────────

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

model CorporateAccount {
  id                 String                 @id @default(cuid())
  tenantId           String
  name               String
  registrationNumber String?
  billingEmail       String
  billingPhone       String?
  contactPerson      String
  contactEmail       String
  contactPhone       String?
  paymentTerms       PaymentTerms           @default(NET_30)
  status             CorporateAccountStatus @default(ACTIVE)
  monthlyBudgetCap   Decimal?               @db.Decimal(12, 2)
  perOrderMaxAmount  Decimal?               @db.Decimal(10, 2)
  currency           String                 @default("EGP")
  createdAt          DateTime               @default(now())
  updatedAt          DateTime               @updatedAt

  departments CorporateDepartment[]
  members     CorporateMembership[]
  orderTags   CorporateOrderTag[]
  invoices    CorporateInvoice[]
  vendorRules CorporateVendorRule[]

  @@index([tenantId, status])
  @@map("corporate_accounts")
}

model CorporateDepartment {
  id                 String   @id @default(cuid())
  corporateAccountId String
  name               String
  code               String
  monthlyBudget      Decimal? @db.Decimal(12, 2)
  isActive           Boolean  @default(true)
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt

  account   CorporateAccount      @relation(fields: [corporateAccountId], references: [id], onDelete: Cascade)
  members   CorporateMembership[]
  orderTags CorporateOrderTag[]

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

  account         CorporateAccount          @relation(fields: [corporateAccountId], references: [id], onDelete: Cascade)
  department      CorporateDepartment?      @relation(fields: [departmentId], references: [id], onDelete: SetNull)
  user            User?                     @relation(fields: [userId], references: [id], onDelete: SetNull)
  spendingRecords CorporateSpendingRecord[]
  orderTags       CorporateOrderTag[]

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
  id                 String                 @id @default(cuid())
  corporateAccountId String
  invoiceNumber      String                 @unique
  periodStart        DateTime
  periodEnd          DateTime
  status             CorporateInvoiceStatus @default(DRAFT)
  subtotal           Decimal                @db.Decimal(12, 2)
  tax                Decimal                @db.Decimal(12, 2)
  total              Decimal                @db.Decimal(12, 2)
  currency           String                 @default("EGP")
  issuedAt           DateTime?
  dueAt              DateTime?
  paidAt             DateTime?
  lineItemsJson      Json                   @default("[]")
  createdAt          DateTime               @default(now())

  account   CorporateAccount           @relation(fields: [corporateAccountId], references: [id], onDelete: Cascade)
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

- [ ] **Step 2: Add relations to existing models**

In the **User** model (around line 211), add before `@@unique`:
```prisma
  corporateMemberships CorporateMembership[]
```

In the **Order** model (around line 911), add before `@@index`:
```prisma
  corporateTag  CorporateOrderTag?
```

In the **Vendor** model (around line 461), add before `@@unique`:
```prisma
  corporateVendorRules CorporateVendorRule[]
```

- [ ] **Step 3: Push schema to database**

Run: `cd apps/api && npx prisma db push`

Expected: "Your database is now in sync with your Prisma schema."

- [ ] **Step 4: Generate Prisma client**

Run: `cd apps/api && npx prisma generate`

Expected: "✔ Generated Prisma Client"

- [ ] **Step 5: Verify existing tests still pass**

Run: `pnpm -r test`

Expected: All 672 tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/api/prisma/schema.prisma
git commit -m "feat(corporate): add 8 models and 7 enums for corporate accounts schema"
```

---

## Task 2: DTOs — All Corporate Data Transfer Objects

**Files:**
- Create: `apps/api/src/modules/corporate/dto/corporate-account.dto.ts`
- Create: `apps/api/src/modules/corporate/dto/corporate-department.dto.ts`
- Create: `apps/api/src/modules/corporate/dto/corporate-member.dto.ts`
- Create: `apps/api/src/modules/corporate/dto/corporate-invoice.dto.ts`
- Create: `apps/api/src/modules/corporate/dto/corporate-report.dto.ts`
- Create: `apps/api/src/modules/corporate/dto/corporate-vendor-rule.dto.ts`

- [ ] **Step 1: Create account DTOs**

```typescript
// apps/api/src/modules/corporate/dto/corporate-account.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  Min,
  IsEmail,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CorporateAccountStatus, PaymentTerms } from '@prisma/client';

export class CreateCorporateAccountDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  registrationNumber?: string;

  @ApiProperty()
  @IsEmail()
  billingEmail!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  billingPhone?: string;

  @ApiProperty()
  @IsString()
  contactPerson!: string;

  @ApiProperty()
  @IsEmail()
  contactEmail!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPhone?: string;

  @ApiPropertyOptional({ enum: PaymentTerms, default: PaymentTerms.NET_30 })
  @IsOptional()
  @IsEnum(PaymentTerms)
  paymentTerms?: PaymentTerms;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlyBudgetCap?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  perOrderMaxAmount?: number;
}

export class UpdateCorporateAccountDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  registrationNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  billingEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  billingPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPerson?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPhone?: string;

  @ApiPropertyOptional({ enum: PaymentTerms })
  @IsOptional()
  @IsEnum(PaymentTerms)
  paymentTerms?: PaymentTerms;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlyBudgetCap?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  perOrderMaxAmount?: number;
}

export class UpdateCorporateAccountStatusDto {
  @ApiProperty({ enum: CorporateAccountStatus })
  @IsEnum(CorporateAccountStatus)
  status!: CorporateAccountStatus;
}

export class CorporateAccountQueryDto {
  @ApiPropertyOptional({ enum: CorporateAccountStatus })
  @IsOptional()
  @IsEnum(CorporateAccountStatus)
  status?: CorporateAccountStatus;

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
  limit?: number;
}
```

- [ ] **Step 2: Create department DTOs**

```typescript
// apps/api/src/modules/corporate/dto/corporate-department.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsNumber, IsBoolean, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCorporateDepartmentDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty({ description: 'Short code like ENG, HR, MKT' })
  @IsString()
  code!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlyBudget?: number;
}

export class UpdateCorporateDepartmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlyBudget?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
```

- [ ] **Step 3: Create member DTOs**

```typescript
// apps/api/src/modules/corporate/dto/corporate-member.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsEmail,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CorporateMemberRole, CorporateMemberStatus } from '@prisma/client';

export class InviteMemberDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  inviteEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  invitePhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ enum: CorporateMemberRole, default: CorporateMemberRole.MEMBER })
  @IsOptional()
  @IsEnum(CorporateMemberRole)
  role?: CorporateMemberRole;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  dailySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  weeklySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlySpendingLimit?: number;
}

export class LinkMemberDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ enum: CorporateMemberRole, default: CorporateMemberRole.MEMBER })
  @IsOptional()
  @IsEnum(CorporateMemberRole)
  role?: CorporateMemberRole;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  dailySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  weeklySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlySpendingLimit?: number;
}

export class UpdateMemberDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ enum: CorporateMemberRole })
  @IsOptional()
  @IsEnum(CorporateMemberRole)
  role?: CorporateMemberRole;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  dailySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  weeklySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlySpendingLimit?: number;
}

export class UpdateMemberStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED', 'REMOVED'] })
  @IsEnum(CorporateMemberStatus)
  status!: CorporateMemberStatus;
}

export class MemberQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ enum: CorporateMemberStatus })
  @IsOptional()
  @IsEnum(CorporateMemberStatus)
  status?: CorporateMemberStatus;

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
  limit?: number;
}
```

- [ ] **Step 4: Create invoice DTOs**

```typescript
// apps/api/src/modules/corporate/dto/corporate-invoice.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsEnum, IsNumber, IsDateString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { CorporateInvoiceStatus } from '@prisma/client';

export class GenerateInvoiceDto {
  @ApiProperty({ description: 'Period start ISO date' })
  @IsDateString()
  periodStart!: string;

  @ApiProperty({ description: 'Period end ISO date' })
  @IsDateString()
  periodEnd!: string;
}

export class UpdateInvoiceStatusDto {
  @ApiProperty({ enum: CorporateInvoiceStatus })
  @IsEnum(CorporateInvoiceStatus)
  status!: CorporateInvoiceStatus;
}

export class InvoiceQueryDto {
  @ApiPropertyOptional({ enum: CorporateInvoiceStatus })
  @IsOptional()
  @IsEnum(CorporateInvoiceStatus)
  status?: CorporateInvoiceStatus;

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
  limit?: number;
}
```

- [ ] **Step 5: Create report DTOs**

```typescript
// apps/api/src/modules/corporate/dto/corporate-report.dto.ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsDateString, IsEnum } from 'class-validator';

export class SpendingReportQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  memberId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class ExportQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}
```

- [ ] **Step 6: Create vendor rule DTOs**

```typescript
// apps/api/src/modules/corporate/dto/corporate-vendor-rule.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsEnum } from 'class-validator';
import { VendorRuleType } from '@prisma/client';

export class CreateVendorRuleDto {
  @ApiProperty()
  @IsString()
  vendorId!: string;

  @ApiProperty({ enum: VendorRuleType })
  @IsEnum(VendorRuleType)
  ruleType!: VendorRuleType;
}
```

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/modules/corporate/dto/
git commit -m "feat(corporate): add all DTOs for corporate module"
```

---

## Task 3: CorporateAccountsService + Tests

**Files:**
- Create: `apps/api/src/modules/corporate/services/corporate-accounts.service.ts`
- Create: `apps/api/test/corporate-accounts.e2e-spec.ts`

- [ ] **Step 1: Write the accounts e2e test**

```typescript
// apps/api/test/corporate-accounts.e2e-spec.ts
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Corporate Accounts (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let adminToken: string;
  let customerToken: string;
  let accountId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= 'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??= 'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(mockSms)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    // Tenant via SaaS signup
    slug = `corp-acct-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'Corp Accounts Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);

    adminToken = signupRes.body.data.accessToken;

    // Customer for auth testing
    const custPhone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: custPhone, countryCode: 'EG' })
      .expect(202);

    const code = mockSms.sentMessages[mockSms.sentMessages.length - 1].body.match(/code is (\d{6})/)?.[1];
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code })
      .expect(200);

    customerToken = verifyRes.body.data.accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('POST /corporate/accounts — admin creates corporate account', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Acme Corp',
        billingEmail: 'billing@acme.com',
        contactPerson: 'John Doe',
        contactEmail: 'john@acme.com',
        monthlyBudgetCap: 50000,
        perOrderMaxAmount: 500,
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      name: 'Acme Corp',
      billingEmail: 'billing@acme.com',
      status: 'ACTIVE',
      paymentTerms: 'NET_30',
    });
    accountId = res.body.data.id;
  });

  it('GET /corporate/accounts — lists accounts with pagination', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /corporate/accounts/:id — returns account detail', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(accountId);
    expect(res.body.data.name).toBe('Acme Corp');
  });

  it('PATCH /corporate/accounts/:id — updates account', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Acme Corporation', paymentTerms: 'NET_60' })
      .expect(200);

    expect(res.body.data.name).toBe('Acme Corporation');
    expect(res.body.data.paymentTerms).toBe('NET_60');
  });

  it('PATCH /corporate/accounts/:id/status — suspends account', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(200);

    expect(res.body.data.status).toBe('SUSPENDED');
  });

  it('PATCH /corporate/accounts/:id/status — reactivates account', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE' })
      .expect(200);
  });

  it('GET /corporate/accounts — filter by status', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/corporate/accounts?status=ACTIVE')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    res.body.data.forEach((a: any) => expect(a.status).toBe('ACTIVE'));
  });

  it('POST /corporate/accounts — customer cannot create', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Nope', billingEmail: 'x@y.com', contactPerson: 'Z', contactEmail: 'z@y.com' })
      .expect(403);
  });
});
```

- [ ] **Step 2: Implement CorporateAccountsService**

```typescript
// apps/api/src/modules/corporate/services/corporate-accounts.service.ts
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma, CorporateAccountStatus } from '@prisma/client';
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
      this.prisma.corporateAccount.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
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

    this.prisma.logAudit('CorporateAccount', 'STATUS_CHANGE', id);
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
    };
  }
}
```

- [ ] **Step 3: Create skeleton module, controller, and remaining service stubs**

Create the module file:

```typescript
// apps/api/src/modules/corporate/corporate.module.ts
import { Module } from '@nestjs/common';
import { CorporateController } from './corporate.controller';
import { CorporateAccountsService } from './services/corporate-accounts.service';
import { CorporateDepartmentsService } from './services/corporate-departments.service';
import { CorporateMembersService } from './services/corporate-members.service';
import { CorporateOrdersService } from './services/corporate-orders.service';
import { CorporateInvoicesService } from './services/corporate-invoices.service';
import { CorporateReportsService } from './services/corporate-reports.service';
import { CorporateVendorRulesService } from './services/corporate-vendor-rules.service';

@Module({
  controllers: [CorporateController],
  providers: [
    CorporateAccountsService,
    CorporateDepartmentsService,
    CorporateMembersService,
    CorporateOrdersService,
    CorporateInvoicesService,
    CorporateReportsService,
    CorporateVendorRulesService,
  ],
  exports: [CorporateOrdersService],
})
export class CorporateModule {}
```

Create controller with just the accounts endpoints for now (other endpoints added in their respective tasks):

```typescript
// apps/api/src/modules/corporate/corporate.controller.ts
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CorporateAccountsService } from './services/corporate-accounts.service';
import { CorporateDepartmentsService } from './services/corporate-departments.service';
import { CorporateMembersService } from './services/corporate-members.service';
import { CorporateInvoicesService } from './services/corporate-invoices.service';
import { CorporateReportsService } from './services/corporate-reports.service';
import { CorporateVendorRulesService } from './services/corporate-vendor-rules.service';
import {
  CreateCorporateAccountDto,
  UpdateCorporateAccountDto,
  UpdateCorporateAccountStatusDto,
  CorporateAccountQueryDto,
} from './dto/corporate-account.dto';
import { CreateCorporateDepartmentDto, UpdateCorporateDepartmentDto } from './dto/corporate-department.dto';
import { InviteMemberDto, LinkMemberDto, UpdateMemberDto, UpdateMemberStatusDto, MemberQueryDto } from './dto/corporate-member.dto';
import { GenerateInvoiceDto, UpdateInvoiceStatusDto, InvoiceQueryDto } from './dto/corporate-invoice.dto';
import { SpendingReportQueryDto, ExportQueryDto } from './dto/corporate-report.dto';
import { CreateVendorRuleDto } from './dto/corporate-vendor-rule.dto';
import type { Response } from 'express';

@ApiTags('corporate')
@ApiBearerAuth()
@Controller('corporate')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CorporateController {
  constructor(
    private readonly accounts: CorporateAccountsService,
    private readonly departments: CorporateDepartmentsService,
    private readonly members: CorporateMembersService,
    private readonly invoices: CorporateInvoicesService,
    private readonly reports: CorporateReportsService,
    private readonly vendorRules: CorporateVendorRulesService,
  ) {}

  // ─── Accounts ───

  @Post('accounts')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Create corporate account' })
  async createAccount(@Body() dto: CreateCorporateAccountDto) {
    return { data: await this.accounts.create(dto) };
  }

  @Get('accounts')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'List corporate accounts' })
  async listAccounts(@Query() query: CorporateAccountQueryDto) {
    const result = await this.accounts.findAll(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('accounts/:id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get corporate account detail' })
  async getAccount(
    @Param('id') id: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) {
      await this.members.requireCorpAdmin(id, user.id);
    }
    return { data: await this.accounts.findById(id) };
  }

  @Patch('accounts/:id')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Update corporate account' })
  async updateAccount(@Param('id') id: string, @Body() dto: UpdateCorporateAccountDto) {
    return { data: await this.accounts.update(id, dto) };
  }

  @Patch('accounts/:id/status')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Change corporate account status' })
  async updateAccountStatus(@Param('id') id: string, @Body() dto: UpdateCorporateAccountStatusDto) {
    return { data: await this.accounts.updateStatus(id, dto) };
  }

  // ─── Departments ───

  @Post('accounts/:accountId/departments')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Create department' })
  async createDepartment(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: CreateCorporateDepartmentDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.departments.create(accountId, dto) };
  }

  @Get('accounts/:accountId/departments')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List departments' })
  async listDepartments(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.departments.findAll(accountId) };
  }

  @Patch('accounts/:accountId/departments/:deptId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Update department' })
  async updateDepartment(
    @Param('accountId') accountId: string,
    @Param('deptId') deptId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: UpdateCorporateDepartmentDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.departments.update(accountId, deptId, dto) };
  }

  @Delete('accounts/:accountId/departments/:deptId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Deactivate department' })
  async deleteDepartment(
    @Param('accountId') accountId: string,
    @Param('deptId') deptId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.departments.deactivate(accountId, deptId) };
  }

  // ─── Members ───

  @Post('accounts/:accountId/members/invite')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Invite member by email or phone' })
  async inviteMember(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: InviteMemberDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.members.invite(accountId, dto) };
  }

  @Post('accounts/:accountId/members/link')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Link existing user by userId' })
  async linkMember(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: LinkMemberDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.members.link(accountId, dto) };
  }

  @Get('accounts/:accountId/members')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List members' })
  async listMembers(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Query() query: MemberQueryDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    const result = await this.members.findAll(accountId, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Patch('accounts/:accountId/members/:memberId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Update member' })
  async updateMember(
    @Param('accountId') accountId: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: UpdateMemberDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.members.update(accountId, memberId, dto) };
  }

  @Patch('accounts/:accountId/members/:memberId/status')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Suspend or remove member' })
  async updateMemberStatus(
    @Param('accountId') accountId: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: UpdateMemberStatusDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.members.updateStatus(accountId, memberId, dto) };
  }

  @Post('accept-invite')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Accept a pending corporate invite' })
  async acceptInvite(@CurrentUser() user: { id: string }) {
    return { data: await this.members.acceptInvite(user.id) };
  }

  // ─── Invoices ───

  @Post('accounts/:accountId/invoices/generate')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Generate monthly invoice' })
  async generateInvoice(
    @Param('accountId') accountId: string,
    @Body() dto: GenerateInvoiceDto,
  ) {
    return { data: await this.invoices.generate(accountId, dto) };
  }

  @Get('accounts/:accountId/invoices')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List invoices' })
  async listInvoices(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Query() query: InvoiceQueryDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    const result = await this.invoices.findAll(accountId, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('accounts/:accountId/invoices/:invoiceId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get invoice detail' })
  async getInvoice(
    @Param('accountId') accountId: string,
    @Param('invoiceId') invoiceId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.invoices.findById(accountId, invoiceId) };
  }

  @Patch('accounts/:accountId/invoices/:invoiceId/status')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Update invoice status' })
  async updateInvoiceStatus(
    @Param('accountId') accountId: string,
    @Param('invoiceId') invoiceId: string,
    @Body() dto: UpdateInvoiceStatusDto,
  ) {
    return { data: await this.invoices.updateStatus(accountId, invoiceId, dto) };
  }

  @Get('accounts/:accountId/invoices/:invoiceId/statement')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get invoice statement' })
  async getStatement(
    @Param('accountId') accountId: string,
    @Param('invoiceId') invoiceId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.invoices.getStatement(accountId, invoiceId) };
  }

  // ─── Reports ───

  @Get('accounts/:accountId/reports/spending')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Spending report' })
  async spendingReport(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Query() query: SpendingReportQueryDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.reports.spending(accountId, query) };
  }

  @Get('accounts/:accountId/reports/budget-utilization')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Budget utilization report' })
  async budgetUtilization(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.reports.budgetUtilization(accountId) };
  }

  @Get('accounts/:accountId/reports/top-items')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Top ordered items/vendors' })
  async topItems(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Query() query: SpendingReportQueryDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.reports.topItems(accountId, query) };
  }

  @Get('accounts/:accountId/reports/export')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'CSV export' })
  async exportCsv(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Query() query: ExportQueryDto,
    @Res() res: Response,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    const csv = await this.reports.exportCsv(accountId, query);
    res.set({ 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename=corporate-spending.csv' });
    res.send(csv);
  }

  // ─── Vendor Rules ───

  @Post('accounts/:accountId/vendor-rules')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Add vendor rule' })
  async addVendorRule(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: CreateVendorRuleDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.vendorRules.create(accountId, dto) };
  }

  @Get('accounts/:accountId/vendor-rules')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List vendor rules' })
  async listVendorRules(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.vendorRules.findAll(accountId) };
  }

  @Delete('accounts/:accountId/vendor-rules/:ruleId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Remove vendor rule' })
  async removeVendorRule(
    @Param('accountId') accountId: string,
    @Param('ruleId') ruleId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    await this.vendorRules.remove(accountId, ruleId);
    return { data: { deleted: true } };
  }
}
```

Create empty service stubs for services not yet implemented (so the module compiles). Each stub is an `@Injectable()` class with placeholder methods that throw `NotImplementedException`. These will be replaced in their respective tasks.

```typescript
// apps/api/src/modules/corporate/services/corporate-departments.service.ts
import { Injectable, NotImplementedException } from '@nestjs/common';
@Injectable()
export class CorporateDepartmentsService {
  async create(_accountId: string, _dto: any) { throw new NotImplementedException(); }
  async findAll(_accountId: string) { throw new NotImplementedException(); }
  async update(_accountId: string, _deptId: string, _dto: any) { throw new NotImplementedException(); }
  async deactivate(_accountId: string, _deptId: string) { throw new NotImplementedException(); }
}
```

```typescript
// apps/api/src/modules/corporate/services/corporate-members.service.ts
import { Injectable, ForbiddenException, NotImplementedException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
@Injectable()
export class CorporateMembersService {
  constructor(private readonly prisma: PrismaService) {}
  async requireCorpAdmin(accountId: string, userId: string) {
    const m = await this.prisma.corporateMembership.findFirst({
      where: { corporateAccountId: accountId, userId, role: 'ADMIN', status: 'ACTIVE' },
    });
    if (!m) throw new ForbiddenException('Not a corporate admin for this account');
    return m;
  }
  async invite(_accountId: string, _dto: any) { throw new NotImplementedException(); }
  async link(_accountId: string, _dto: any) { throw new NotImplementedException(); }
  async findAll(_accountId: string, _query: any) { throw new NotImplementedException(); }
  async update(_accountId: string, _memberId: string, _dto: any) { throw new NotImplementedException(); }
  async updateStatus(_accountId: string, _memberId: string, _dto: any) { throw new NotImplementedException(); }
  async acceptInvite(_userId: string) { throw new NotImplementedException(); }
}
```

```typescript
// apps/api/src/modules/corporate/services/corporate-orders.service.ts
import { Injectable, NotImplementedException } from '@nestjs/common';
@Injectable()
export class CorporateOrdersService {
  async validateCorporateOrder(_userId: string, _corporateAccountId: string, _departmentId: string | undefined, _orderTotal: number, _vendorId: string): Promise<{ corporateAccountId: string; departmentId: string | null; membershipId: string }> { throw new NotImplementedException(); }
  async recordCorporateSpending(_orderId: string, _amount: number, _membershipId: string, _corporateAccountId: string, _departmentId: string | null, _costCenter: string | undefined): Promise<void> { throw new NotImplementedException(); }
  async reverseCorporateSpending(_orderId: string): Promise<void> { throw new NotImplementedException(); }
}
```

```typescript
// apps/api/src/modules/corporate/services/corporate-invoices.service.ts
import { Injectable, NotImplementedException } from '@nestjs/common';
@Injectable()
export class CorporateInvoicesService {
  async generate(_accountId: string, _dto: any) { throw new NotImplementedException(); }
  async findAll(_accountId: string, _query: any) { throw new NotImplementedException(); }
  async findById(_accountId: string, _invoiceId: string) { throw new NotImplementedException(); }
  async updateStatus(_accountId: string, _invoiceId: string, _dto: any) { throw new NotImplementedException(); }
  async getStatement(_accountId: string, _invoiceId: string) { throw new NotImplementedException(); }
}
```

```typescript
// apps/api/src/modules/corporate/services/corporate-reports.service.ts
import { Injectable, NotImplementedException } from '@nestjs/common';
@Injectable()
export class CorporateReportsService {
  async spending(_accountId: string, _query: any) { throw new NotImplementedException(); }
  async budgetUtilization(_accountId: string) { throw new NotImplementedException(); }
  async topItems(_accountId: string, _query: any) { throw new NotImplementedException(); }
  async exportCsv(_accountId: string, _query: any): Promise<string> { throw new NotImplementedException(); }
}
```

```typescript
// apps/api/src/modules/corporate/services/corporate-vendor-rules.service.ts
import { Injectable, NotImplementedException } from '@nestjs/common';
@Injectable()
export class CorporateVendorRulesService {
  async create(_accountId: string, _dto: any) { throw new NotImplementedException(); }
  async findAll(_accountId: string) { throw new NotImplementedException(); }
  async remove(_accountId: string, _ruleId: string) { throw new NotImplementedException(); }
}
```

- [ ] **Step 4: Register CorporateModule in AppModule**

In `apps/api/src/app.module.ts`, add:
```typescript
import { CorporateModule } from './modules/corporate/corporate.module';
```
And add `CorporateModule` to the `imports` array after `QuickCommerceModule`.

- [ ] **Step 5: Run the accounts e2e test**

Run: `cd apps/api && npx vitest run test/corporate-accounts.e2e-spec.ts`

Expected: All 8 tests pass.

- [ ] **Step 6: Verify all existing tests still pass**

Run: `pnpm -r test`

Expected: 680 tests pass (672 + 8 new).

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/modules/corporate/ apps/api/src/app.module.ts apps/api/test/corporate-accounts.e2e-spec.ts
git commit -m "feat(corporate): add CorporateAccountsService with CRUD, status lifecycle, and 8 e2e tests"
```

---

## Task 4: CorporateDepartmentsService + Tests

**Files:**
- Modify: `apps/api/src/modules/corporate/services/corporate-departments.service.ts` (replace stub)
- Create: `apps/api/test/corporate-departments.e2e-spec.ts`

- [ ] **Step 1: Write departments e2e test**

```typescript
// apps/api/test/corporate-departments.e2e-spec.ts
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Corporate Departments (e2e)', () => {
  let app: INestApplication;
  let slug: string;
  let adminToken: string;
  let accountId: string;
  let deptId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= 'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??= 'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER).useValue(mockSms).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    slug = `corp-dept-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup').set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'Dept Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);
    adminToken = signupRes.body.data.accessToken;

    const acctRes = await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Dept Corp', billingEmail: 'b@d.com', contactPerson: 'A', contactEmail: 'a@d.com' })
      .expect(201);
    accountId = acctRes.body.data.id;
  });

  afterAll(async () => { await app?.close(); });

  it('POST — creates department', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/departments`)
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Engineering', code: 'ENG', monthlyBudget: 10000 })
      .expect(201);
    expect(res.body.data).toMatchObject({ name: 'Engineering', code: 'ENG', isActive: true });
    expect(res.body.data.monthlyBudget).toBe(10000);
    deptId = res.body.data.id;
  });

  it('POST — rejects duplicate code', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/departments`)
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Engineering 2', code: 'ENG' })
      .expect(409);
  });

  it('GET — lists departments', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/departments`)
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('PATCH — updates department', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}/departments/${deptId}`)
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Engineering Team', monthlyBudget: 15000 })
      .expect(200);
    expect(res.body.data.name).toBe('Engineering Team');
    expect(res.body.data.monthlyBudget).toBe(15000);
  });

  it('DELETE — deactivates department', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/corporate/accounts/${accountId}/departments/${deptId}`)
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(res.body.data.isActive).toBe(false);
  });

  it('POST — creates second department without budget', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/departments`)
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'HR', code: 'HR' })
      .expect(201);
    expect(res.body.data.monthlyBudget).toBeNull();
  });
});
```

- [ ] **Step 2: Replace departments service stub with full implementation**

```typescript
// apps/api/src/modules/corporate/services/corporate-departments.service.ts
import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { CreateCorporateDepartmentDto, UpdateCorporateDepartmentDto } from '../dto/corporate-department.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class CorporateDepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(accountId: string, dto: CreateCorporateDepartmentDto) {
    this.requireTenant();
    await this.requireAccount(accountId);

    try {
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
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException(`Department code "${dto.code}" already exists for this account`);
      }
      throw e;
    }
  }

  async findAll(accountId: string) {
    this.requireTenant();
    return (await this.prisma.corporateDepartment.findMany({
      where: { corporateAccountId: accountId },
      orderBy: { createdAt: 'asc' },
    })).map((d) => this.toDto(d));
  }

  async update(accountId: string, deptId: string, dto: UpdateCorporateDepartmentDto) {
    this.requireTenant();
    const existing = await this.prisma.corporateDepartment.findFirst({
      where: { id: deptId, corporateAccountId: accountId },
    });
    if (!existing) throw new NotFoundException(`Department ${deptId} not found`);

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
    const existing = await this.prisma.corporateDepartment.findFirst({
      where: { id: deptId, corporateAccountId: accountId },
    });
    if (!existing) throw new NotFoundException(`Department ${deptId} not found`);

    const updated = await this.prisma.corporateDepartment.update({
      where: { id: deptId },
      data: { isActive: false },
    });

    this.prisma.logAudit('CorporateDepartment', 'DEACTIVATE', deptId);
    return this.toDto(updated);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private async requireAccount(accountId: string) {
    const tenantId = this.requireTenant();
    const account = await this.prisma.corporateAccount.findFirst({ where: { id: accountId, tenantId } });
    if (!account) throw new NotFoundException(`Corporate account ${accountId} not found`);
    return account;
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
```

- [ ] **Step 3: Run departments test**

Run: `cd apps/api && npx vitest run test/corporate-departments.e2e-spec.ts`

Expected: All 6 tests pass.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/modules/corporate/services/corporate-departments.service.ts apps/api/test/corporate-departments.e2e-spec.ts
git commit -m "feat(corporate): add CorporateDepartmentsService with CRUD, budget, deactivation and 6 e2e tests"
```

---

## Task 5: CorporateMembersService + Tests

**Files:**
- Modify: `apps/api/src/modules/corporate/services/corporate-members.service.ts` (replace stub)
- Create: `apps/api/test/corporate-members.e2e-spec.ts`

- [ ] **Step 1: Write members e2e test**

The test must cover: invite by email, invite by phone, manual link by userId, accept-invite matching, suspend/remove, duplicate detection. It needs a customer token to test accept-invite. The setup creates a tenant, admin, and two customers (one for invite, one for link). See `test/qc-express-config.e2e-spec.ts` for OTP flow pattern.

Key test cases (~10 tests):
1. Invite member by email → status INVITED, userId null
2. Invite member by phone → status INVITED
3. Link existing user → status ACTIVE, userId set
4. Accept invite (customer whose email matches) → status ACTIVE, userId set
5. Invite duplicate email → 409
6. List members with filter
7. Update member (change department, spending limits)
8. Suspend member
9. Remove member
10. Invite to non-existent account → 404

- [ ] **Step 2: Replace members service stub with full implementation**

```typescript
// apps/api/src/modules/corporate/services/corporate-members.service.ts
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma, CorporateMemberStatus } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { InviteMemberDto, LinkMemberDto, UpdateMemberDto, UpdateMemberStatusDto, MemberQueryDto } from '../dto/corporate-member.dto';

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
    await this.requireAccount(accountId);

    if (!dto.inviteEmail && !dto.invitePhone) {
      throw new BadRequestException('Either inviteEmail or invitePhone is required');
    }

    const existing = await this.prisma.corporateMembership.findFirst({
      where: {
        corporateAccountId: accountId,
        status: { in: ['INVITED', 'ACTIVE'] },
        OR: [
          ...(dto.inviteEmail ? [{ inviteEmail: dto.inviteEmail }] : []),
          ...(dto.invitePhone ? [{ invitePhone: dto.invitePhone }] : []),
        ],
      },
    });
    if (existing) throw new ConflictException('User is already a member of this corporate account');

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

    this.prisma.logAudit('CorporateMembership', 'INVITE', membership.id);
    return this.toDto(membership);
  }

  async link(accountId: string, dto: LinkMemberDto) {
    this.requireTenant();
    await this.requireAccount(accountId);

    const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!user) throw new NotFoundException(`User ${dto.userId} not found`);

    const existing = await this.prisma.corporateMembership.findFirst({
      where: { corporateAccountId: accountId, userId: dto.userId, status: { in: ['ACTIVE', 'INVITED'] } },
    });
    if (existing) throw new ConflictException('User is already a member of this corporate account');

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

    this.prisma.logAudit('CorporateMembership', 'LINK', membership.id);
    return this.toDto(membership);
  }

  async acceptInvite(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const conditions: Prisma.CorporateMembershipWhereInput[] = [];
    if (user.email) conditions.push({ inviteEmail: user.email });
    if (user.phone) conditions.push({ invitePhone: user.phone });
    if (conditions.length === 0) throw new BadRequestException('No email or phone on your account to match');

    const invite = await this.prisma.corporateMembership.findFirst({
      where: { status: 'INVITED', OR: conditions },
    });
    if (!invite) throw new NotFoundException('No pending invite found');

    const updated = await this.prisma.corporateMembership.update({
      where: { id: invite.id },
      data: { userId, status: 'ACTIVE', joinedAt: new Date() },
    });

    this.prisma.logAudit('CorporateMembership', 'ACCEPT_INVITE', updated.id);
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
      this.prisma.corporateMembership.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
      this.prisma.corporateMembership.count({ where }),
    ]);

    return { data: members.map((m) => this.toDto(m)), total };
  }

  async update(accountId: string, memberId: string, dto: UpdateMemberDto) {
    this.requireTenant();
    const existing = await this.prisma.corporateMembership.findFirst({
      where: { id: memberId, corporateAccountId: accountId },
    });
    if (!existing) throw new NotFoundException(`Member ${memberId} not found`);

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
    const existing = await this.prisma.corporateMembership.findFirst({
      where: { id: memberId, corporateAccountId: accountId },
    });
    if (!existing) throw new NotFoundException(`Member ${memberId} not found`);

    const updated = await this.prisma.corporateMembership.update({
      where: { id: memberId },
      data: { status: dto.status },
    });

    this.prisma.logAudit('CorporateMembership', 'STATUS_CHANGE', memberId);
    return this.toDto(updated);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private async requireAccount(accountId: string) {
    const tenantId = this.requireTenant();
    const account = await this.prisma.corporateAccount.findFirst({ where: { id: accountId, tenantId } });
    if (!account) throw new NotFoundException(`Corporate account ${accountId} not found`);
    return account;
  }

  private toDto(m: any) {
    return {
      id: m.id,
      corporateAccountId: m.corporateAccountId,
      departmentId: m.departmentId,
      userId: m.userId,
      role: m.role,
      status: m.status,
      inviteEmail: m.inviteEmail,
      invitePhone: m.invitePhone,
      dailySpendingLimit: m.dailySpendingLimit ? Number(m.dailySpendingLimit) : null,
      weeklySpendingLimit: m.weeklySpendingLimit ? Number(m.weeklySpendingLimit) : null,
      monthlySpendingLimit: m.monthlySpendingLimit ? Number(m.monthlySpendingLimit) : null,
      invitedAt: m.invitedAt.toISOString(),
      joinedAt: m.joinedAt?.toISOString() ?? null,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
  }
}
```

- [ ] **Step 3: Run members test**

Run: `cd apps/api && npx vitest run test/corporate-members.e2e-spec.ts`

Expected: All ~10 tests pass.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/modules/corporate/services/corporate-members.service.ts apps/api/test/corporate-members.e2e-spec.ts
git commit -m "feat(corporate): add CorporateMembersService with invite, link, accept-invite and 10 e2e tests"
```

---

## Task 6: CorporateVendorRulesService + Tests

**Files:**
- Modify: `apps/api/src/modules/corporate/services/corporate-vendor-rules.service.ts` (replace stub)
- Create: `apps/api/test/corporate-vendor-rules.e2e-spec.ts`

- [ ] **Step 1: Write vendor rules e2e test**

Key test cases (~4 tests):
1. Add ALLOW rule for a vendor → 201
2. Add DENY rule to same account (has ALLOW rules) → 400 "ALLOW and DENY rules cannot coexist"
3. List rules → returns ALLOW rule
4. Remove rule → deleted

- [ ] **Step 2: Replace vendor rules service stub**

```typescript
// apps/api/src/modules/corporate/services/corporate-vendor-rules.service.ts
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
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
    await this.requireAccount(accountId);

    const existingRules = await this.prisma.corporateVendorRule.findMany({
      where: { corporateAccountId: accountId },
      select: { ruleType: true },
    });

    if (existingRules.length > 0) {
      const existingType = existingRules[0].ruleType;
      if (existingType !== dto.ruleType) {
        throw new BadRequestException('ALLOW and DENY rules cannot coexist for the same corporate account');
      }
    }

    try {
      const rule = await this.prisma.corporateVendorRule.create({
        data: { corporateAccountId: accountId, vendorId: dto.vendorId, ruleType: dto.ruleType },
        include: { vendor: { select: { nameEn: true } } },
      });
      this.prisma.logAudit('CorporateVendorRule', 'CREATE', rule.id);
      return this.toDto(rule);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Vendor rule already exists for this vendor');
      }
      throw e;
    }
  }

  async findAll(accountId: string) {
    this.requireTenant();
    const rules = await this.prisma.corporateVendorRule.findMany({
      where: { corporateAccountId: accountId },
      include: { vendor: { select: { nameEn: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rules.map((r) => this.toDto(r));
  }

  async remove(accountId: string, ruleId: string) {
    this.requireTenant();
    const existing = await this.prisma.corporateVendorRule.findFirst({
      where: { id: ruleId, corporateAccountId: accountId },
    });
    if (!existing) throw new NotFoundException(`Vendor rule ${ruleId} not found`);

    await this.prisma.corporateVendorRule.delete({ where: { id: ruleId } });
    this.prisma.logAudit('CorporateVendorRule', 'DELETE', ruleId);
  }

  async checkVendorAllowed(accountId: string, vendorId: string): Promise<void> {
    const rules = await this.prisma.corporateVendorRule.findMany({
      where: { corporateAccountId: accountId },
    });
    if (rules.length === 0) return;

    const ruleType = rules[0].ruleType;
    const vendorIds = rules.map((r) => r.vendorId);

    if (ruleType === 'DENY' && vendorIds.includes(vendorId)) {
      throw new BadRequestException('Vendor not allowed for this corporate account');
    }
    if (ruleType === 'ALLOW' && !vendorIds.includes(vendorId)) {
      throw new BadRequestException('Vendor not in corporate allowed vendors list');
    }
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private async requireAccount(accountId: string) {
    const tenantId = this.requireTenant();
    const account = await this.prisma.corporateAccount.findFirst({ where: { id: accountId, tenantId } });
    if (!account) throw new NotFoundException(`Corporate account ${accountId} not found`);
    return account;
  }

  private toDto(rule: any) {
    return {
      id: rule.id,
      corporateAccountId: rule.corporateAccountId,
      vendorId: rule.vendorId,
      vendorName: rule.vendor?.nameEn ?? null,
      ruleType: rule.ruleType,
      createdAt: rule.createdAt.toISOString(),
    };
  }
}
```

- [ ] **Step 3: Run vendor rules test**

Run: `cd apps/api && npx vitest run test/corporate-vendor-rules.e2e-spec.ts`

Expected: All 4 tests pass.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/modules/corporate/services/corporate-vendor-rules.service.ts apps/api/test/corporate-vendor-rules.e2e-spec.ts
git commit -m "feat(corporate): add CorporateVendorRulesService with ALLOW/DENY CRUD and 4 e2e tests"
```

---

## Task 7: CorporateOrdersService + OrdersService Integration + Tests

**Files:**
- Modify: `apps/api/src/modules/corporate/services/corporate-orders.service.ts` (replace stub)
- Modify: `apps/api/src/modules/orders/dto/order.dto.ts`
- Modify: `apps/api/src/modules/orders/orders.service.ts`
- Modify: `apps/api/src/modules/orders/orders.module.ts`
- Create: `apps/api/test/corporate-orders.e2e-spec.ts`

This is the most complex task — it wires corporate spending limits into the order creation flow.

- [ ] **Step 1: Add corporate fields to CreateOrderDto**

In `apps/api/src/modules/orders/dto/order.dto.ts`, add three optional fields to `CreateOrderDto`:

```typescript
  @ApiPropertyOptional({ description: 'Corporate account ID for corporate orders' })
  @IsOptional()
  @IsString()
  corporateAccountId?: string;

  @ApiPropertyOptional({ description: 'Department ID for corporate orders' })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Cost center for corporate orders' })
  @IsOptional()
  @IsString()
  costCenter?: string;
```

- [ ] **Step 2: Replace CorporateOrdersService stub with full implementation**

```typescript
// apps/api/src/modules/corporate/services/corporate-orders.service.ts
import {
  Injectable,
  BadRequestException,
  ForbiddenException,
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
    const account = await this.prisma.corporateAccount.findUnique({ where: { id: corporateAccountId } });
    if (!account) throw new BadRequestException('Corporate account not found');
    if (account.status !== 'ACTIVE') throw new BadRequestException('Corporate account is suspended');

    const membership = await this.prisma.corporateMembership.findFirst({
      where: { corporateAccountId, userId, status: 'ACTIVE' },
    });
    if (!membership) throw new ForbiddenException('Not an active member of this corporate account');

    await this.vendorRules.checkVendorAllowed(corporateAccountId, vendorId);

    if (account.perOrderMaxAmount && orderTotal > Number(account.perOrderMaxAmount)) {
      throw new BadRequestException(
        `Order amount (${orderTotal}) exceeds corporate per-order limit (${Number(account.perOrderMaxAmount)})`,
      );
    }

    const now = new Date();
    const dailyKey = now.toISOString().slice(0, 10);
    const weekNum = this.getISOWeek(now);
    const weeklyKey = `${now.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
    const monthlyKey = now.toISOString().slice(0, 7);

    if (membership.dailySpendingLimit) {
      const record = await this.prisma.corporateSpendingRecord.findUnique({
        where: { membershipId_period_periodKey: { membershipId: membership.id, period: 'DAILY', periodKey: dailyKey } },
      });
      const spent = record ? Number(record.totalSpent) : 0;
      const limit = Number(membership.dailySpendingLimit);
      if (spent + orderTotal > limit) {
        throw new BadRequestException(`Daily spending limit exceeded. Remaining: ${(limit - spent).toFixed(2)}`);
      }
    }

    if (membership.weeklySpendingLimit) {
      const record = await this.prisma.corporateSpendingRecord.findUnique({
        where: { membershipId_period_periodKey: { membershipId: membership.id, period: 'WEEKLY', periodKey: weeklyKey } },
      });
      const spent = record ? Number(record.totalSpent) : 0;
      const limit = Number(membership.weeklySpendingLimit);
      if (spent + orderTotal > limit) {
        throw new BadRequestException(`Weekly spending limit exceeded. Remaining: ${(limit - spent).toFixed(2)}`);
      }
    }

    if (membership.monthlySpendingLimit) {
      const record = await this.prisma.corporateSpendingRecord.findUnique({
        where: { membershipId_period_periodKey: { membershipId: membership.id, period: 'MONTHLY', periodKey: monthlyKey } },
      });
      const spent = record ? Number(record.totalSpent) : 0;
      const limit = Number(membership.monthlySpendingLimit);
      if (spent + orderTotal > limit) {
        throw new BadRequestException(`Monthly spending limit exceeded. Remaining: ${(limit - spent).toFixed(2)}`);
      }
    }

    const resolvedDeptId = departmentId ?? membership.departmentId ?? null;

    if (resolvedDeptId) {
      const dept = await this.prisma.corporateDepartment.findUnique({ where: { id: resolvedDeptId } });
      if (dept?.monthlyBudget) {
        const deptSpent = await this.prisma.corporateOrderTag.aggregate({
          where: {
            corporateAccountId,
            departmentId: resolvedDeptId,
            createdAt: { gte: new Date(`${monthlyKey}-01`) },
            order: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
          },
          _sum: { orderId: true },
        });
        const deptOrderIds = await this.prisma.corporateOrderTag.findMany({
          where: {
            corporateAccountId,
            departmentId: resolvedDeptId,
            createdAt: { gte: new Date(`${monthlyKey}-01`) },
            order: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
          },
          select: { orderId: true },
        });
        const orderTotals = deptOrderIds.length > 0
          ? await this.prisma.order.aggregate({
              where: { id: { in: deptOrderIds.map((t) => t.orderId) } },
              _sum: { total: true },
            })
          : { _sum: { total: null } };
        const spent = orderTotals._sum.total ? Number(orderTotals._sum.total) : 0;
        const budget = Number(dept.monthlyBudget);
        if (spent + orderTotal > budget) {
          throw new BadRequestException(`Department monthly budget exceeded. Remaining: ${(budget - spent).toFixed(2)}`);
        }
      }
    }

    if (account.monthlyBudgetCap) {
      const allTags = await this.prisma.corporateOrderTag.findMany({
        where: {
          corporateAccountId,
          createdAt: { gte: new Date(`${monthlyKey}-01`) },
          order: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
        },
        select: { orderId: true },
      });
      const corpTotal = allTags.length > 0
        ? await this.prisma.order.aggregate({
            where: { id: { in: allTags.map((t) => t.orderId) } },
            _sum: { total: true },
          })
        : { _sum: { total: null } };
      const spent = corpTotal._sum.total ? Number(corpTotal._sum.total) : 0;
      const cap = Number(account.monthlyBudgetCap);
      if (spent + orderTotal > cap) {
        throw new BadRequestException(`Corporate monthly budget cap exceeded. Remaining: ${(cap - spent).toFixed(2)}`);
      }
    }

    return { corporateAccountId, departmentId: resolvedDeptId, membershipId: membership.id };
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
    const dailyKey = now.toISOString().slice(0, 10);
    const weekNum = this.getISOWeek(now);
    const weeklyKey = `${now.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
    const monthlyKey = now.toISOString().slice(0, 7);

    await this.prisma.$transaction([
      this.prisma.corporateOrderTag.create({
        data: { orderId, corporateAccountId, departmentId, membershipId, costCenter: costCenter ?? null },
      }),
      ...(['DAILY', 'WEEKLY', 'MONTHLY'] as const).map((period) => {
        const periodKey = period === 'DAILY' ? dailyKey : period === 'WEEKLY' ? weeklyKey : monthlyKey;
        return this.prisma.corporateSpendingRecord.upsert({
          where: { membershipId_period_periodKey: { membershipId, period, periodKey } },
          create: { membershipId, period, periodKey, totalSpent: amount },
          update: { totalSpent: { increment: amount } },
        });
      }),
    ]);
  }

  async reverseCorporateSpending(orderId: string): Promise<void> {
    const tag = await this.prisma.corporateOrderTag.findUnique({ where: { orderId } });
    if (!tag) return;

    const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { total: true, createdAt: true } });
    if (!order) return;

    const amount = Number(order.total);
    const created = order.createdAt;
    const dailyKey = created.toISOString().slice(0, 10);
    const weekNum = this.getISOWeek(created);
    const weeklyKey = `${created.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
    const monthlyKey = created.toISOString().slice(0, 7);

    await this.prisma.$transaction(
      (['DAILY', 'WEEKLY', 'MONTHLY'] as const).map((period) => {
        const periodKey = period === 'DAILY' ? dailyKey : period === 'WEEKLY' ? weeklyKey : monthlyKey;
        return this.prisma.corporateSpendingRecord.updateMany({
          where: { membershipId: tag.membershipId, period, periodKey },
          data: { totalSpent: { decrement: amount } },
        });
      }),
    );
  }

  private getISOWeek(date: Date): number {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  }
}
```

- [ ] **Step 3: Integrate into OrdersService**

In `apps/api/src/modules/orders/orders.module.ts`, add `CorporateModule` to imports:

```typescript
import { CorporateModule } from '../corporate/corporate.module';
// ...
imports: [PharmacyModule, QuickCommerceModule, CorporateModule],
```

In `apps/api/src/modules/orders/orders.service.ts`:
1. Import and inject `CorporateOrdersService`
2. In `createFromCart()`, after computing `total` but before the `$transaction`, add:

```typescript
    let corporateValidation: { corporateAccountId: string; departmentId: string | null; membershipId: string } | null = null;
    if (dto.corporateAccountId) {
      corporateValidation = await this.corporateOrders.validateCorporateOrder(
        userId, dto.corporateAccountId, dto.departmentId, total, cart.vendorId,
      );
    }
```

3. After the `$transaction` and after the express hooks block, add:

```typescript
    if (corporateValidation) {
      await this.corporateOrders.recordCorporateSpending(
        order.id, total, corporateValidation.membershipId,
        corporateValidation.corporateAccountId, corporateValidation.departmentId,
        dto.costCenter,
      );
    }
```

4. In `cancelOrder()` method, after the `updateStatus` call, add:

```typescript
    await this.corporateOrders.reverseCorporateSpending(id).catch(() => {});
```

- [ ] **Step 4: Write corporate-orders e2e test**

The test needs the full setup: tenant, admin, customer, vendor, branch, zone, product, cart, corporate account, department, membership. Then tests:
1. Place order on corporate tab → 201, order created
2. Place order exceeding per-order max → 400
3. Place order exceeding daily limit → 400
4. Cancel corporate order → spending reversed
5. Place order to denied vendor → 400
6. Place order to allowed vendor not in list → 400
7. Place order with no membership → 403
8. Place order on suspended corporate account → 400
9. Check spending record incremented correctly
10. Place multiple orders up to monthly limit, then one more → 400
11. Department budget enforcement
12. Corporate budget cap enforcement

~12 tests total.

- [ ] **Step 5: Run corporate-orders test**

Run: `cd apps/api && npx vitest run test/corporate-orders.e2e-spec.ts`

Expected: All ~12 tests pass.

- [ ] **Step 6: Verify all existing tests still pass**

Run: `pnpm -r test`

Expected: All tests pass (existing + new).

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/modules/corporate/services/corporate-orders.service.ts apps/api/src/modules/orders/ apps/api/test/corporate-orders.e2e-spec.ts
git commit -m "feat(corporate): add spending limit validation, OrdersService integration, and 12 e2e tests"
```

---

## Task 8: CorporateInvoicesService + Tests

**Files:**
- Modify: `apps/api/src/modules/corporate/services/corporate-invoices.service.ts` (replace stub)
- Create: `apps/api/test/corporate-invoices.e2e-spec.ts`

- [ ] **Step 1: Write invoices e2e test**

Key test cases (~6 tests):
1. Generate invoice with delivered orders → DRAFT with line items
2. Generate invoice for empty period → 400
3. List invoices → paginated
4. Get invoice detail with line items
5. Update status DRAFT → ISSUED → PAID
6. Get statement → department summary JSON

- [ ] **Step 2: Replace invoices service stub**

```typescript
// apps/api/src/modules/corporate/services/corporate-invoices.service.ts
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { GenerateInvoiceDto, UpdateInvoiceStatusDto, InvoiceQueryDto } from '../dto/corporate-invoice.dto';

const TAX_RATES: Record<string, number> = { EGP: 0.14, SAR: 0.15, AED: 0.05 };

@Injectable()
export class CorporateInvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async generate(accountId: string, dto: GenerateInvoiceDto) {
    this.requireTenant();
    const account = await this.requireAccount(accountId);
    const periodStart = new Date(dto.periodStart);
    const periodEnd = new Date(dto.periodEnd);

    const tags = await this.prisma.corporateOrderTag.findMany({
      where: {
        corporateAccountId: accountId,
        createdAt: { gte: periodStart, lte: periodEnd },
        order: { status: 'DELIVERED' },
      },
      include: {
        order: { select: { id: true, orderNumber: true, total: true, vendorId: true } },
        department: { select: { name: true } },
      },
    });

    if (tags.length === 0) throw new BadRequestException('No delivered orders found in this period');

    const subtotal = tags.reduce((sum, t) => sum + Number(t.order.total), 0);
    const taxRate = TAX_RATES[account.currency] ?? 0;
    const tax = +(subtotal * taxRate).toFixed(2);
    const total = +(subtotal + tax).toFixed(2);

    const invoiceCount = await this.prisma.corporateInvoice.count({ where: { corporateAccountId: accountId } });
    const month = dto.periodStart.slice(0, 7);
    const invoiceNumber = `CINV-${month}-${String(invoiceCount + 1).padStart(4, '0')}`;

    const paymentDays = account.paymentTerms === 'NET_15' ? 15 : account.paymentTerms === 'NET_60' ? 60 : 30;
    const issuedAt = new Date();
    const dueAt = new Date(issuedAt.getTime() + paymentDays * 24 * 60 * 60 * 1000);

    const deptSummary: Record<string, number> = {};
    tags.forEach((t) => {
      const deptName = t.department?.name ?? 'Unassigned';
      deptSummary[deptName] = (deptSummary[deptName] ?? 0) + Number(t.order.total);
    });

    const invoice = await this.prisma.$transaction(async (tx) => {
      const inv = await tx.corporateInvoice.create({
        data: {
          corporateAccountId: accountId,
          invoiceNumber,
          periodStart,
          periodEnd,
          subtotal,
          tax,
          total,
          currency: account.currency,
          issuedAt,
          dueAt,
          lineItemsJson: Object.entries(deptSummary).map(([dept, amount]) => ({ department: dept, amount })),
        },
      });

      await tx.corporateInvoiceLineItem.createMany({
        data: tags.map((t) => ({
          invoiceId: inv.id,
          orderId: t.order.id,
          departmentName: t.department?.name ?? null,
          description: `Order ${t.order.orderNumber}`,
          amount: Number(t.order.total),
        })),
      });

      return tx.corporateInvoice.findUniqueOrThrow({
        where: { id: inv.id },
        include: { lineItems: true },
      });
    });

    this.prisma.logAudit('CorporateInvoice', 'GENERATE', invoice.id);
    return this.toDto(invoice);
  }

  async findAll(accountId: string, query: InvoiceQueryDto) {
    this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.CorporateInvoiceWhereInput = {
      corporateAccountId: accountId,
      ...(query.status && { status: query.status }),
    };

    const [invoices, total] = await Promise.all([
      this.prisma.corporateInvoice.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
      this.prisma.corporateInvoice.count({ where }),
    ]);

    return { data: invoices.map((i) => this.toDto(i)), total };
  }

  async findById(accountId: string, invoiceId: string) {
    this.requireTenant();
    const invoice = await this.prisma.corporateInvoice.findFirst({
      where: { id: invoiceId, corporateAccountId: accountId },
      include: { lineItems: true },
    });
    if (!invoice) throw new NotFoundException(`Invoice ${invoiceId} not found`);
    return this.toDto(invoice);
  }

  async updateStatus(accountId: string, invoiceId: string, dto: UpdateInvoiceStatusDto) {
    this.requireTenant();
    const existing = await this.prisma.corporateInvoice.findFirst({
      where: { id: invoiceId, corporateAccountId: accountId },
    });
    if (!existing) throw new NotFoundException(`Invoice ${invoiceId} not found`);

    const data: any = { status: dto.status };
    if (dto.status === 'ISSUED') data.issuedAt = new Date();
    if (dto.status === 'PAID') data.paidAt = new Date();

    const updated = await this.prisma.corporateInvoice.update({ where: { id: invoiceId }, data });
    this.prisma.logAudit('CorporateInvoice', 'STATUS_CHANGE', invoiceId);
    return this.toDto(updated);
  }

  async getStatement(accountId: string, invoiceId: string) {
    this.requireTenant();
    const invoice = await this.prisma.corporateInvoice.findFirst({
      where: { id: invoiceId, corporateAccountId: accountId },
      include: { lineItems: true, account: { select: { name: true, billingEmail: true } } },
    });
    if (!invoice) throw new NotFoundException(`Invoice ${invoiceId} not found`);

    return {
      invoiceNumber: invoice.invoiceNumber,
      corporateName: invoice.account.name,
      billingEmail: invoice.account.billingEmail,
      periodStart: invoice.periodStart.toISOString(),
      periodEnd: invoice.periodEnd.toISOString(),
      subtotal: Number(invoice.subtotal),
      tax: Number(invoice.tax),
      total: Number(invoice.total),
      currency: invoice.currency,
      status: invoice.status,
      issuedAt: invoice.issuedAt?.toISOString() ?? null,
      dueAt: invoice.dueAt?.toISOString() ?? null,
      departmentSummary: invoice.lineItemsJson,
      lineItems: invoice.lineItems.map((li) => ({
        orderId: li.orderId,
        departmentName: li.departmentName,
        description: li.description,
        amount: Number(li.amount),
      })),
    };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private async requireAccount(accountId: string) {
    const tenantId = this.requireTenant();
    const account = await this.prisma.corporateAccount.findFirst({ where: { id: accountId, tenantId } });
    if (!account) throw new NotFoundException(`Corporate account ${accountId} not found`);
    return account;
  }

  private toDto(invoice: any) {
    return {
      id: invoice.id,
      corporateAccountId: invoice.corporateAccountId,
      invoiceNumber: invoice.invoiceNumber,
      periodStart: invoice.periodStart.toISOString(),
      periodEnd: invoice.periodEnd.toISOString(),
      status: invoice.status,
      subtotal: Number(invoice.subtotal),
      tax: Number(invoice.tax),
      total: Number(invoice.total),
      currency: invoice.currency,
      issuedAt: invoice.issuedAt?.toISOString() ?? null,
      dueAt: invoice.dueAt?.toISOString() ?? null,
      paidAt: invoice.paidAt?.toISOString() ?? null,
      lineItemsJson: invoice.lineItemsJson,
      lineItems: invoice.lineItems?.map((li: any) => ({
        id: li.id,
        orderId: li.orderId,
        departmentName: li.departmentName,
        description: li.description,
        amount: Number(li.amount),
      })),
      createdAt: invoice.createdAt.toISOString(),
    };
  }
}
```

- [ ] **Step 3: Run invoices test**

Run: `cd apps/api && npx vitest run test/corporate-invoices.e2e-spec.ts`

Expected: All 6 tests pass.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/modules/corporate/services/corporate-invoices.service.ts apps/api/test/corporate-invoices.e2e-spec.ts
git commit -m "feat(corporate): add CorporateInvoicesService with generation, status, statements and 6 e2e tests"
```

---

## Task 9: CorporateReportsService + Tests

**Files:**
- Modify: `apps/api/src/modules/corporate/services/corporate-reports.service.ts` (replace stub)
- Create: `apps/api/test/corporate-reports.e2e-spec.ts`

- [ ] **Step 1: Write reports e2e test**

Key test cases (~5 tests):
1. Spending report (all) → returns aggregated data
2. Spending report filtered by department → only dept data
3. Budget utilization → per-department budget vs actual
4. Top items → most-ordered products/vendors
5. CSV export → valid CSV format with headers

- [ ] **Step 2: Replace reports service stub**

```typescript
// apps/api/src/modules/corporate/services/corporate-reports.service.ts
import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { SpendingReportQueryDto, ExportQueryDto } from '../dto/corporate-report.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class CorporateReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async spending(accountId: string, query: SpendingReportQueryDto) {
    this.requireTenant();

    const where: Prisma.CorporateOrderTagWhereInput = {
      corporateAccountId: accountId,
      order: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
      ...(query.departmentId && { departmentId: query.departmentId }),
      ...(query.memberId && { membershipId: query.memberId }),
      ...(query.from || query.to ? {
        createdAt: {
          ...(query.from && { gte: new Date(query.from) }),
          ...(query.to && { lte: new Date(query.to) }),
        },
      } : {}),
    };

    const tags = await this.prisma.corporateOrderTag.findMany({
      where,
      include: {
        order: { select: { total: true, vendorId: true, createdAt: true } },
        department: { select: { name: true } },
        membership: { select: { userId: true } },
      },
    });

    const byDepartment: Record<string, number> = {};
    const byEmployee: Record<string, number> = {};
    const byVendor: Record<string, number> = {};
    let totalSpent = 0;

    tags.forEach((t) => {
      const amount = Number(t.order.total);
      totalSpent += amount;
      const dept = t.department?.name ?? 'Unassigned';
      byDepartment[dept] = (byDepartment[dept] ?? 0) + amount;
      if (t.membership?.userId) {
        byEmployee[t.membership.userId] = (byEmployee[t.membership.userId] ?? 0) + amount;
      }
      byVendor[t.order.vendorId] = (byVendor[t.order.vendorId] ?? 0) + amount;
    });

    return {
      totalSpent,
      orderCount: tags.length,
      byDepartment: Object.entries(byDepartment).map(([name, amount]) => ({ name, amount })),
      byEmployee: Object.entries(byEmployee).map(([userId, amount]) => ({ userId, amount })),
      byVendor: Object.entries(byVendor).map(([vendorId, amount]) => ({ vendorId, amount })),
    };
  }

  async budgetUtilization(accountId: string) {
    this.requireTenant();
    const monthlyKey = new Date().toISOString().slice(0, 7);

    const departments = await this.prisma.corporateDepartment.findMany({
      where: { corporateAccountId: accountId, isActive: true },
    });

    const results = await Promise.all(
      departments.map(async (dept) => {
        const tags = await this.prisma.corporateOrderTag.findMany({
          where: {
            corporateAccountId: accountId,
            departmentId: dept.id,
            createdAt: { gte: new Date(`${monthlyKey}-01`) },
            order: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
          },
          select: { orderId: true },
        });

        let spent = 0;
        if (tags.length > 0) {
          const agg = await this.prisma.order.aggregate({
            where: { id: { in: tags.map((t) => t.orderId) } },
            _sum: { total: true },
          });
          spent = agg._sum.total ? Number(agg._sum.total) : 0;
        }

        return {
          departmentId: dept.id,
          departmentName: dept.name,
          budget: dept.monthlyBudget ? Number(dept.monthlyBudget) : null,
          spent,
          utilization: dept.monthlyBudget ? +((spent / Number(dept.monthlyBudget)) * 100).toFixed(1) : null,
        };
      }),
    );

    return results;
  }

  async topItems(accountId: string, query: SpendingReportQueryDto) {
    this.requireTenant();

    const where: Prisma.CorporateOrderTagWhereInput = {
      corporateAccountId: accountId,
      order: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
      ...(query.from || query.to ? {
        createdAt: {
          ...(query.from && { gte: new Date(query.from) }),
          ...(query.to && { lte: new Date(query.to) }),
        },
      } : {}),
    };

    const tags = await this.prisma.corporateOrderTag.findMany({
      where,
      select: { orderId: true },
    });

    if (tags.length === 0) return { topProducts: [], topVendors: [] };

    const orderIds = tags.map((t) => t.orderId);

    const items = await this.prisma.orderItem.findMany({
      where: { orderId: { in: orderIds } },
      select: { productId: true, nameEn: true, quantity: true, totalPrice: true },
    });

    const productMap: Record<string, { nameEn: string; quantity: number; total: number }> = {};
    items.forEach((item) => {
      if (!productMap[item.productId]) {
        productMap[item.productId] = { nameEn: item.nameEn, quantity: 0, total: 0 };
      }
      productMap[item.productId].quantity += item.quantity;
      productMap[item.productId].total += Number(item.totalPrice);
    });

    const topProducts = Object.entries(productMap)
      .map(([productId, data]) => ({ productId, ...data }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    const orders = await this.prisma.order.findMany({
      where: { id: { in: orderIds } },
      select: { vendorId: true, total: true },
    });

    const vendorMap: Record<string, number> = {};
    orders.forEach((o) => {
      vendorMap[o.vendorId] = (vendorMap[o.vendorId] ?? 0) + Number(o.total);
    });

    const topVendors = Object.entries(vendorMap)
      .map(([vendorId, total]) => ({ vendorId, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    return { topProducts, topVendors };
  }

  async exportCsv(accountId: string, query: ExportQueryDto): Promise<string> {
    this.requireTenant();

    const where: Prisma.CorporateOrderTagWhereInput = {
      corporateAccountId: accountId,
      order: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
      ...(query.departmentId && { departmentId: query.departmentId }),
      ...(query.from || query.to ? {
        createdAt: {
          ...(query.from && { gte: new Date(query.from) }),
          ...(query.to && { lte: new Date(query.to) }),
        },
      } : {}),
    };

    const tags = await this.prisma.corporateOrderTag.findMany({
      where,
      include: {
        order: { select: { orderNumber: true, total: true, createdAt: true, vendorId: true } },
        department: { select: { name: true } },
        membership: { select: { userId: true, user: { select: { fullName: true, email: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const header = 'Order Number,Date,Department,Employee,Amount,Vendor ID,Cost Center';
    const rows = tags.map((t) => [
      t.order.orderNumber,
      t.order.createdAt.toISOString().slice(0, 10),
      t.department?.name ?? '',
      t.membership?.user?.fullName ?? t.membership?.user?.email ?? '',
      Number(t.order.total).toFixed(2),
      t.order.vendorId,
      t.costCenter ?? '',
    ].join(','));

    return [header, ...rows].join('\n');
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
```

- [ ] **Step 3: Run reports test**

Run: `cd apps/api && npx vitest run test/corporate-reports.e2e-spec.ts`

Expected: All 5 tests pass.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/modules/corporate/services/corporate-reports.service.ts apps/api/test/corporate-reports.e2e-spec.ts
git commit -m "feat(corporate): add CorporateReportsService with spending, budget utilization, top items, CSV export and 5 e2e tests"
```

---

## Task 10: Full Integration Test + Progress Update

**Files:**
- None new (verification only)

- [ ] **Step 1: Run full test suite**

Run: `pnpm -r test`

Expected: ~723 tests pass (672 original + ~51 new) across ~95 test files.

- [ ] **Step 2: Verify schema is in sync**

Run: `cd apps/api && npx prisma db push`

Expected: "Your database is now in sync with your Prisma schema."

- [ ] **Step 3: Count new files and models**

Run:
```bash
echo "=== Source files ===" && find apps/api/src/modules/corporate -name '*.ts' | wc -l
echo "=== Test files ===" && find apps/api/test -name 'corporate-*' | wc -l
echo "=== Prisma models ===" && grep -c "^model " apps/api/prisma/schema.prisma
echo "=== Total tests ===" && cd apps/api && npx vitest run --reporter=verbose 2>&1 | grep "Tests " | tail -1
```

Expected:
- ~15 source files (7 services + 6 DTOs + module + controller)
- 7 test files
- 67 Prisma models (59 + 8 new)
- ~723 tests

- [ ] **Step 4: Update progress report**

Create or update `docs/progress-2026-05-09.md` with Corporate Module details (models added, endpoints, test count).

- [ ] **Step 5: Commit progress update**

```bash
git add docs/progress-2026-05-09.md
git commit -m "docs: update progress report with Corporate Module completion"
```

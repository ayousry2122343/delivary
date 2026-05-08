# QuickCommerce Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add express delivery, dark store inventory, rider pooling, and express zone configuration to the Delivary platform.

**Architecture:** Single NestJS module at `src/modules/quick-commerce/` with four sub-services (ExpressConfigService, InventoryService, BatchDispatchService, ExpressSlaService). Extends existing DeliveryZone, VendorBranch, Order, ProductAvailability, and DispatchAssignment models. New RiderBatch and InventoryAdjustment models. Hooks into OrdersService via an exported QuickCommerceHooksService.

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL 16 + PostGIS, TypeScript 5.9, Vitest + supertest, @nestjs/schedule (cron)

**Spec:** `docs/superpowers/specs/2026-05-09-quickcommerce-module-design.md`

---

## File Map

### New files

| File | Responsibility |
|------|---------------|
| `src/modules/quick-commerce/quick-commerce.module.ts` | Module declaration, imports, exports |
| `src/modules/quick-commerce/quick-commerce.controller.ts` | All QC endpoints (~20 routes) |
| `src/modules/quick-commerce/services/express-config.service.ts` | Zone/branch express settings, eligibility check |
| `src/modules/quick-commerce/services/inventory.service.ts` | Stock CRUD, reserve/release, low-stock cron |
| `src/modules/quick-commerce/services/batch-dispatch.service.ts` | Rider pooling, batch lifecycle, route optimization |
| `src/modules/quick-commerce/services/express-sla.service.ts` | SLA deadline, breach detection, reports |
| `src/modules/quick-commerce/services/quick-commerce-hooks.service.ts` | Facade called by OrdersService at lifecycle points |
| `src/modules/quick-commerce/dto/express-config.dto.ts` | Zone/branch config DTOs |
| `src/modules/quick-commerce/dto/inventory.dto.ts` | Stock/adjustment DTOs |
| `src/modules/quick-commerce/dto/batch-dispatch.dto.ts` | Batch DTOs |
| `test/qc-express-config.e2e-spec.ts` | Express config e2e tests |
| `test/qc-inventory.e2e-spec.ts` | Inventory e2e tests |
| `test/qc-batch-dispatch.e2e-spec.ts` | Batch dispatch e2e tests |
| `test/qc-express-sla.e2e-spec.ts` | SLA e2e tests |

### Modified files

| File | Change |
|------|--------|
| `prisma/schema.prisma` | Add fields to 5 models, add 2 enums, add 2 new models, update 3 relation lists |
| `src/app.module.ts:37-79` | Import QuickCommerceModule |
| `src/modules/orders/orders.module.ts:1-12` | Import QuickCommerceModule |
| `src/modules/orders/orders.service.ts:1-19` | Add QuickCommerceHooksService import |
| `src/modules/orders/orders.service.ts:51-178` | Add express logic to createFromCart |
| `src/modules/orders/orders.service.ts:280-333` | Add express hooks to updateStatus |
| `src/modules/orders/dto/order.dto.ts:14-43` | Add isExpress field to CreateOrderDto |

---

## Task 1: Schema — Extend Existing Models

**Files:**
- Modify: `apps/api/prisma/schema.prisma:107-130` (DeliveryZone)
- Modify: `apps/api/prisma/schema.prisma:471-500` (VendorBranch)
- Modify: `apps/api/prisma/schema.prisma:725-739` (ProductAvailability)
- Modify: `apps/api/prisma/schema.prisma:854-903` (Order)
- Modify: `apps/api/prisma/schema.prisma:973-999` (DriverProfile)
- Modify: `apps/api/prisma/schema.prisma:1070-1092` (DispatchAssignment)

- [ ] **Step 1: Add express fields to DeliveryZone**

In `apps/api/prisma/schema.prisma`, in the `DeliveryZone` model, add these fields after `surgeMultiplier` (line 116) and before the `polygon` line (line 118):

```prisma
  isExpressEnabled    Boolean  @default(false)
  expressMaxRadiusKm  Decimal? @db.Decimal(8, 2)
  expressFeeOverride  Decimal? @db.Decimal(10, 2)
```

Also add `batches RiderBatch[]` after `driverShifts` in the relations section (after line 125).

- [ ] **Step 2: Add express fields to VendorBranch**

In the `VendorBranch` model, add these fields after `isDefault` (line 485) and before `createdAt` (line 486):

```prisma
  isExpressEnabled    Boolean  @default(false)
  expressDeliveryMins Int      @default(30)
  expressSurcharge    Decimal? @db.Decimal(10, 2)
```

- [ ] **Step 3: Extend ProductAvailability**

In the `ProductAvailability` model, add after `stockQty` (line 730) and before `updatedAt` (line 731):

```prisma
  reservedQty       Int       @default(0)
  lowStockThreshold Int?
  lastAuditedAt     DateTime?
```

Also add `adjustments InventoryAdjustment[]` after the `branch` relation (after line 734).

- [ ] **Step 4: Add express fields to Order**

In the `Order` model, add after `estimatedDeliveryMins` (line 881) and before `createdAt` (line 882):

```prisma
  isExpress           Boolean   @default(false)
  expressSurcharge    Decimal?  @db.Decimal(10, 2)
  expressDeadlineAt   DateTime?
  isExpressOnTime     Boolean?
```

- [ ] **Step 5: Add batchId to DispatchAssignment**

In the `DispatchAssignment` model, add after `note` (line 1081) and before `createdAt` (line 1082):

```prisma
  batchId     String?
```

Also add in the relations section (after `driver`, line 1087):

```prisma
  batch       RiderBatch?    @relation(fields: [batchId], references: [id], onDelete: SetNull)
```

- [ ] **Step 6: Add batches relation to DriverProfile**

In the `DriverProfile` model, add after `assignments` (line 998):

```prisma
  batches         RiderBatch[]
```

- [ ] **Step 7: Run prisma format and verify**

Run: `cd apps/api && npx prisma format`
Expected: schema formatted, no errors.

- [ ] **Step 8: Commit**

```bash
git add apps/api/prisma/schema.prisma
git commit -m "feat(quick-commerce): extend existing models with express, inventory, and batch fields"
```

---

## Task 2: Schema — Add New Enums and Models

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (append after OrderPrescription, line 1687)

- [ ] **Step 1: Add new enums and models to end of schema**

Append to end of `apps/api/prisma/schema.prisma`:

```prisma
// ───────────────────────────── QuickCommerce ─────────────────────────────

enum AdjustmentType {
  RECEIVE
  WRITE_OFF
  RESERVATION
  RELEASE
  AUDIT_CORRECTION
}

enum BatchStatus {
  PENDING
  ASSIGNED
  IN_PROGRESS
  COMPLETED
  CANCELLED
}

model InventoryAdjustment {
  id                    String         @id @default(cuid())
  tenantId              String
  productAvailabilityId String
  type                  AdjustmentType
  quantityChange        Int
  quantityBefore        Int
  quantityAfter         Int
  reason                String?
  referenceId           String?
  performedBy           String?
  createdAt             DateTime       @default(now())

  productAvailability ProductAvailability @relation(fields: [productAvailabilityId], references: [id], onDelete: Cascade)

  @@index([tenantId, productAvailabilityId])
  @@index([tenantId, createdAt])
  @@index([referenceId])
  @@map("inventory_adjustments")
}

model RiderBatch {
  id          String      @id @default(cuid())
  tenantId    String
  driverId    String?
  zoneId      String
  status      BatchStatus @default(PENDING)
  maxOrders   Int         @default(3)
  routeJson   Json?
  assignedAt  DateTime?
  completedAt DateTime?
  createdAt   DateTime    @default(now())
  updatedAt   DateTime    @updatedAt

  driver      DriverProfile? @relation(fields: [driverId], references: [id], onDelete: SetNull)
  zone        DeliveryZone   @relation(fields: [zoneId], references: [id], onDelete: Restrict)
  assignments DispatchAssignment[]

  @@index([tenantId, status])
  @@index([tenantId, zoneId, status])
  @@map("rider_batches")
}
```

- [ ] **Step 2: Format and push schema**

```bash
cd apps/api && npx prisma format && npx prisma db push
```

Expected: `Your database is now in sync with your Prisma schema.`

- [ ] **Step 3: Generate Prisma client**

```bash
cd apps/api && npx prisma generate
```

Expected: `✔ Generated Prisma Client`

- [ ] **Step 4: Commit**

```bash
git add apps/api/prisma/schema.prisma
git commit -m "feat(quick-commerce): add InventoryAdjustment and RiderBatch models with enums"
```

---

## Task 3: DTOs

**Files:**
- Create: `apps/api/src/modules/quick-commerce/dto/express-config.dto.ts`
- Create: `apps/api/src/modules/quick-commerce/dto/inventory.dto.ts`
- Create: `apps/api/src/modules/quick-commerce/dto/batch-dispatch.dto.ts`

- [ ] **Step 1: Create express-config DTOs**

Create `apps/api/src/modules/quick-commerce/dto/express-config.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsNumber, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateZoneExpressDto {
  @ApiProperty()
  @IsBoolean()
  isExpressEnabled!: boolean;

  @ApiPropertyOptional({ description: 'Max express delivery radius in km' })
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Type(() => Number)
  expressMaxRadiusKm?: number;

  @ApiPropertyOptional({ description: 'Override express fee for this zone' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  expressFeeOverride?: number;
}

export class UpdateBranchExpressDto {
  @ApiProperty()
  @IsBoolean()
  isExpressEnabled!: boolean;

  @ApiPropertyOptional({ description: 'Express delivery SLA in minutes', default: 30 })
  @IsOptional()
  @IsNumber()
  @Min(5)
  @Type(() => Number)
  expressDeliveryMins?: number;

  @ApiPropertyOptional({ description: 'Express surcharge amount' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  expressSurcharge?: number;
}

export class CheckEligibilityQueryDto {
  @ApiProperty()
  @IsString()
  branchId!: string;

  @ApiProperty()
  @IsNumber()
  @Type(() => Number)
  lat!: number;

  @ApiProperty()
  @IsNumber()
  @Type(() => Number)
  lng!: number;
}

export class ExpressZoneQueryDto {
  @ApiProperty()
  @IsString()
  cityId!: string;
}

export interface EligibilityResult {
  eligible: boolean;
  reason?: string;
  surcharge?: number;
  estimatedMins?: number;
}

export interface ExpressZoneResponseDto {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  isExpressEnabled: boolean;
  expressMaxRadiusKm: number | null;
  expressFeeOverride: number | null;
  baseDeliveryFee: number;
}
```

- [ ] **Step 2: Create inventory DTOs**

Create `apps/api/src/modules/quick-commerce/dto/inventory.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsNumber,
  IsEnum,
  Min,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AdjustmentType } from '@prisma/client';

export class ReceiveStockDto {
  @ApiProperty()
  @IsString()
  productId!: string;

  @ApiProperty({ minimum: 1 })
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  quantity!: number;
}

export class WriteOffStockDto {
  @ApiProperty()
  @IsString()
  productId!: string;

  @ApiProperty({ minimum: 1 })
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  quantity!: number;

  @ApiProperty()
  @IsString()
  reason!: string;
}

export class AuditStockDto {
  @ApiProperty()
  @IsString()
  productId!: string;

  @ApiProperty({ minimum: 0 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  actualQty!: number;
}

export class ReserveItemDto {
  @ApiProperty()
  @IsString()
  productId!: string;

  @ApiProperty({ minimum: 1 })
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  qty!: number;
}

export class StockQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  productId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number;
}

export class AdjustmentQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  productId?: string;

  @ApiPropertyOptional({ enum: AdjustmentType })
  @IsOptional()
  @IsEnum(AdjustmentType)
  type?: AdjustmentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  to?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number;
}

export interface StockItemResponseDto {
  productAvailabilityId: string;
  productId: string;
  productNameEn: string;
  productNameAr: string;
  branchId: string;
  stockQty: number;
  reservedQty: number;
  availableQty: number;
  lowStockThreshold: number | null;
  isLowStock: boolean;
  lastAuditedAt: string | null;
}

export interface AdjustmentResponseDto {
  id: string;
  type: AdjustmentType;
  quantityChange: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string | null;
  referenceId: string | null;
  performedBy: string | null;
  createdAt: string;
}
```

- [ ] **Step 3: Create batch-dispatch DTOs**

Create `apps/api/src/modules/quick-commerce/dto/batch-dispatch.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsNumber, IsEnum, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { BatchStatus } from '@prisma/client';

export class BatchRespondDto {
  @ApiProperty()
  @IsBoolean()
  accept!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class BatchListQueryDto {
  @ApiPropertyOptional({ enum: BatchStatus })
  @IsOptional()
  @IsEnum(BatchStatus)
  status?: BatchStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  zoneId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number;
}

export class SlaReportQueryDto {
  @ApiProperty({ description: 'ISO date string' })
  @IsString()
  from!: string;

  @ApiProperty({ description: 'ISO date string' })
  @IsString()
  to!: string;
}

export class LateOrdersQueryDto {
  @ApiProperty()
  @IsString()
  from!: string;

  @ApiProperty()
  @IsString()
  to!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number;
}

export interface BatchResponseDto {
  id: string;
  tenantId: string;
  driverId: string | null;
  zoneId: string;
  status: BatchStatus;
  maxOrders: number;
  orderCount: number;
  routeJson: unknown;
  assignedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BatchDetailResponseDto extends BatchResponseDto {
  orders: {
    orderId: string;
    orderNumber: string;
    status: string;
    deliveryLat: number | null;
    deliveryLng: number | null;
    sequence: number;
  }[];
  driver: {
    id: string;
    userId: string;
    currentLat: number | null;
    currentLng: number | null;
  } | null;
}

export interface SlaReportResponseDto {
  totalExpress: number;
  onTime: number;
  late: number;
  complianceRate: number;
}

export interface LateOrderResponseDto {
  orderId: string;
  orderNumber: string;
  branchId: string | null;
  expressDeadlineAt: string;
  deliveredAt: string;
  lateByMins: number;
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/modules/quick-commerce/dto/
git commit -m "feat(quick-commerce): add DTOs for express config, inventory, and batch dispatch"
```

---

## Task 4: ExpressConfigService

**Files:**
- Create: `apps/api/src/modules/quick-commerce/services/express-config.service.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/test/qc-express-config.e2e-spec.ts`:

```typescript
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

describe('QuickCommerce Express Config (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let countryId: string;
  let cityId: string;
  let zoneId: string;
  let vendorId: string;
  let branchId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(mockSms)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    // Setup: tenant + country + city + zone + vendor + branch
    slug = `qc-cfg-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'QC Config Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // Create country
    const countryRes = await request(app.getHttpServer())
      .post('/api/v1/geography/countries')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'EG', nameEn: 'Egypt', nameAr: 'مصر', currency: 'EGP', vatPercent: 14, phonePrefix: '+20' })
      .expect(201);
    countryId = countryRes.body.data.id;

    // Create city
    const cityRes = await request(app.getHttpServer())
      .post('/api/v1/geography/cities')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ countryId, code: 'CAI', nameEn: 'Cairo', nameAr: 'القاهرة', centerLat: 30.0444, centerLng: 31.2357 })
      .expect(201);
    cityId = cityRes.body.data.id;

    // Create zone with polygon around central Cairo
    const zoneRes = await request(app.getHttpServer())
      .post('/api/v1/geography/zones')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        cityId,
        code: 'CAI-C',
        nameEn: 'Cairo Central',
        nameAr: 'وسط القاهرة',
        baseDeliveryFee: 15,
        minOrderValue: 50,
        polygon: {
          type: 'Polygon',
          coordinates: [[[31.20, 30.00], [31.30, 30.00], [31.30, 30.10], [31.20, 30.10], [31.20, 30.00]]],
        },
      })
      .expect(201);
    zoneId = zoneRes.body.data.id;

    // Create vendor + branch in zone
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Express Grocery', nameAr: 'بقالة اكسبرس', type: 'GROCERY' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Main Store', nameAr: 'المتجر الرئيسي',
        latitude: 30.0444, longitude: 31.2357,
        deliveryZoneId: zoneId,
      })
      .expect(201);
    branchId = branchRes.body.data.id;

    // Create customer
    const custRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: '+201099990001', purpose: 'LOGIN' })
      .expect(201);

    const custOtp = mockSms.lastCode;
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: '+201099990001', code: custOtp, purpose: 'LOGIN' })
      .expect(201);
    customerToken = verifyRes.body.data.accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  // ─── Tests ───

  it('PATCH /zones/:zoneId — enable express on zone', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/quick-commerce/express/zones/${zoneId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isExpressEnabled: true, expressMaxRadiusKm: 5, expressFeeOverride: 10 })
      .expect(200);

    expect(res.body.data.isExpressEnabled).toBe(true);
    expect(res.body.data.expressMaxRadiusKm).toBe(5);
    expect(res.body.data.expressFeeOverride).toBe(10);
  });

  it('GET /zones?cityId= — list express zones', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/express/zones?cityId=${cityId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].isExpressEnabled).toBe(true);
  });

  it('PATCH /branches/:branchId — configure branch express', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/quick-commerce/express/branches/${branchId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isExpressEnabled: true, expressDeliveryMins: 25, expressSurcharge: 8 })
      .expect(200);

    expect(res.body.data.isExpressEnabled).toBe(true);
    expect(res.body.data.expressDeliveryMins).toBe(25);
    expect(res.body.data.expressSurcharge).toBe(8);
  });

  it('PATCH /branches/:branchId — reject when zone not express-enabled', async () => {
    // Create a second zone without express
    const zone2Res = await request(app.getHttpServer())
      .post('/api/v1/geography/zones')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        cityId,
        code: 'CAI-N',
        nameEn: 'Cairo North',
        nameAr: 'شمال القاهرة',
        baseDeliveryFee: 20,
        polygon: {
          type: 'Polygon',
          coordinates: [[[31.20, 30.10], [31.30, 30.10], [31.30, 30.20], [31.20, 30.20], [31.20, 30.10]]],
        },
      })
      .expect(201);
    const zone2Id = zone2Res.body.data.id;

    // Create branch in non-express zone
    const branch2Res = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'North Store', nameAr: 'متجر الشمال', latitude: 30.15, longitude: 31.25, deliveryZoneId: zone2Id })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/quick-commerce/express/branches/${branch2Res.body.data.id}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isExpressEnabled: true })
      .expect(400);
  });

  it('GET /check-eligibility — eligible customer', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/express/check-eligibility?branchId=${branchId}&lat=30.05&lng=31.24`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.eligible).toBe(true);
    expect(res.body.data.surcharge).toBeDefined();
    expect(res.body.data.estimatedMins).toBeDefined();
  });

  it('GET /check-eligibility — customer outside zone', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/express/check-eligibility?branchId=${branchId}&lat=31.00&lng=32.00`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.eligible).toBe(false);
    expect(res.body.data.reason).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/qc-express-config.e2e-spec.ts --reporter=verbose 2>&1 | tail -20`
Expected: FAIL — module/service/controller not found.

- [ ] **Step 3: Implement ExpressConfigService**

Create `apps/api/src/modules/quick-commerce/services/express-config.service.ts`:

```typescript
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  UpdateZoneExpressDto,
  UpdateBranchExpressDto,
  EligibilityResult,
  ExpressZoneResponseDto,
} from '../dto/express-config.dto';

@Injectable()
export class ExpressConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async updateZoneExpressConfig(
    zoneId: string,
    dto: UpdateZoneExpressDto,
  ): Promise<ExpressZoneResponseDto> {
    const zone = await this.prisma.deliveryZone.findUnique({ where: { id: zoneId } });
    if (!zone) throw new NotFoundException(`Zone ${zoneId} not found`);

    const updated = await this.prisma.deliveryZone.update({
      where: { id: zoneId },
      data: {
        isExpressEnabled: dto.isExpressEnabled,
        ...(dto.expressMaxRadiusKm !== undefined && { expressMaxRadiusKm: dto.expressMaxRadiusKm }),
        ...(dto.expressFeeOverride !== undefined && { expressFeeOverride: dto.expressFeeOverride }),
      },
    });

    return this.toZoneDto(updated);
  }

  async getExpressZones(cityId: string): Promise<ExpressZoneResponseDto[]> {
    const zones = await this.prisma.deliveryZone.findMany({
      where: { cityId, isExpressEnabled: true, status: 'ACTIVE' },
      orderBy: { code: 'asc' },
    });
    return zones.map((z) => this.toZoneDto(z));
  }

  async updateBranchExpressConfig(
    branchId: string,
    dto: UpdateBranchExpressDto,
  ) {
    const branch = await this.prisma.vendorBranch.findUnique({
      where: { id: branchId },
      include: { zone: { select: { isExpressEnabled: true } } },
    });
    if (!branch) throw new NotFoundException(`Branch ${branchId} not found`);

    if (dto.isExpressEnabled && (!branch.zone || !branch.zone.isExpressEnabled)) {
      throw new BadRequestException(
        'Cannot enable express on a branch whose delivery zone is not express-enabled',
      );
    }

    const updated = await this.prisma.vendorBranch.update({
      where: { id: branchId },
      data: {
        isExpressEnabled: dto.isExpressEnabled,
        ...(dto.expressDeliveryMins !== undefined && { expressDeliveryMins: dto.expressDeliveryMins }),
        ...(dto.expressSurcharge !== undefined && { expressSurcharge: dto.expressSurcharge }),
      },
    });

    return {
      id: updated.id,
      isExpressEnabled: updated.isExpressEnabled,
      expressDeliveryMins: updated.expressDeliveryMins,
      expressSurcharge: updated.expressSurcharge ? Number(updated.expressSurcharge) : null,
    };
  }

  async checkExpressEligibility(
    branchId: string,
    customerLat: number,
    customerLng: number,
  ): Promise<EligibilityResult> {
    const branch = await this.prisma.vendorBranch.findUnique({
      where: { id: branchId },
      include: { zone: true },
    });
    if (!branch) throw new NotFoundException(`Branch ${branchId} not found`);

    if (!branch.isExpressEnabled) {
      return { eligible: false, reason: 'Branch does not support express delivery' };
    }

    if (!branch.zone || !branch.zone.isExpressEnabled) {
      return { eligible: false, reason: 'Delivery zone does not support express' };
    }

    // Check if customer is within the zone polygon using PostGIS
    const inZone = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT EXISTS(
        SELECT 1 FROM delivery_zones
        WHERE id = ${branch.zone.id}
        AND status = 'ACTIVE'
        AND ST_Contains(polygon, ST_SetSRID(ST_MakePoint(${customerLng}::float8, ${customerLat}::float8), 4326))
      ) AS found
    `;

    if (!inZone[0]?.found) {
      return { eligible: false, reason: 'Express delivery not available at this location' };
    }

    // Check distance if max radius is set
    if (branch.zone.expressMaxRadiusKm) {
      const distResult = await this.prisma.$queryRaw<{ distance_km: number }[]>`
        SELECT ST_Distance(
          ST_SetSRID(ST_MakePoint(${Number(branch.longitude)}::float8, ${Number(branch.latitude)}::float8), 4326)::geography,
          ST_SetSRID(ST_MakePoint(${customerLng}::float8, ${customerLat}::float8), 4326)::geography
        ) / 1000.0 AS distance_km
      `;

      if (distResult[0]?.distance_km > Number(branch.zone.expressMaxRadiusKm)) {
        return { eligible: false, reason: 'Customer is outside express delivery radius' };
      }
    }

    const surcharge = branch.zone.expressFeeOverride
      ? Number(branch.zone.expressFeeOverride)
      : branch.expressSurcharge
        ? Number(branch.expressSurcharge)
        : 0;

    return {
      eligible: true,
      surcharge,
      estimatedMins: branch.expressDeliveryMins,
    };
  }

  private toZoneDto(zone: {
    id: string;
    code: string;
    nameEn: string;
    nameAr: string;
    isExpressEnabled: boolean;
    expressMaxRadiusKm: any;
    expressFeeOverride: any;
    baseDeliveryFee: any;
  }): ExpressZoneResponseDto {
    return {
      id: zone.id,
      code: zone.code,
      nameEn: zone.nameEn,
      nameAr: zone.nameAr,
      isExpressEnabled: zone.isExpressEnabled,
      expressMaxRadiusKm: zone.expressMaxRadiusKm ? Number(zone.expressMaxRadiusKm) : null,
      expressFeeOverride: zone.expressFeeOverride ? Number(zone.expressFeeOverride) : null,
      baseDeliveryFee: Number(zone.baseDeliveryFee),
    };
  }
}
```

- [ ] **Step 4: Create the module, controller (express config section), and register in AppModule**

Create `apps/api/src/modules/quick-commerce/quick-commerce.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { QuickCommerceController } from './quick-commerce.controller';
import { ExpressConfigService } from './services/express-config.service';
import { InventoryService } from './services/inventory.service';
import { BatchDispatchService } from './services/batch-dispatch.service';
import { ExpressSlaService } from './services/express-sla.service';
import { QuickCommerceHooksService } from './services/quick-commerce-hooks.service';

@Module({
  controllers: [QuickCommerceController],
  providers: [
    ExpressConfigService,
    InventoryService,
    BatchDispatchService,
    ExpressSlaService,
    QuickCommerceHooksService,
  ],
  exports: [QuickCommerceHooksService, ExpressConfigService],
})
export class QuickCommerceModule {}
```

Create stub files for the other three services (so the module compiles):

`apps/api/src/modules/quick-commerce/services/inventory.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';

@Injectable()
export class InventoryService {}
```

`apps/api/src/modules/quick-commerce/services/batch-dispatch.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';

@Injectable()
export class BatchDispatchService {}
```

`apps/api/src/modules/quick-commerce/services/express-sla.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';

@Injectable()
export class ExpressSlaService {}
```

`apps/api/src/modules/quick-commerce/services/quick-commerce-hooks.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';

@Injectable()
export class QuickCommerceHooksService {}
```

Create `apps/api/src/modules/quick-commerce/quick-commerce.controller.ts` with express config endpoints:

```typescript
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { ExpressConfigService } from './services/express-config.service';
import {
  UpdateZoneExpressDto,
  UpdateBranchExpressDto,
  CheckEligibilityQueryDto,
  ExpressZoneQueryDto,
} from './dto/express-config.dto';

@ApiTags('quick-commerce')
@ApiBearerAuth()
@Controller('quick-commerce')
@UseGuards(JwtAuthGuard, RolesGuard)
export class QuickCommerceController {
  constructor(
    private readonly expressConfig: ExpressConfigService,
  ) {}

  // ─── Express Config ───

  @Patch('express/zones/:zoneId')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Enable/configure express on a delivery zone' })
  async updateZoneExpress(
    @Param('zoneId') zoneId: string,
    @Body() dto: UpdateZoneExpressDto,
  ) {
    return { data: await this.expressConfig.updateZoneExpressConfig(zoneId, dto) };
  }

  @Get('express/zones')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'List express-enabled zones for a city' })
  async listExpressZones(@Query() query: ExpressZoneQueryDto) {
    return { data: await this.expressConfig.getExpressZones(query.cityId) };
  }

  @Patch('express/branches/:branchId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Configure branch express settings' })
  async updateBranchExpress(
    @Param('branchId') branchId: string,
    @Body() dto: UpdateBranchExpressDto,
  ) {
    return { data: await this.expressConfig.updateBranchExpressConfig(branchId, dto) };
  }

  @Get('express/check-eligibility')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Check express delivery eligibility' })
  async checkEligibility(@Query() query: CheckEligibilityQueryDto) {
    return { data: await this.expressConfig.checkExpressEligibility(query.branchId, query.lat, query.lng) };
  }
}
```

Add to `apps/api/src/app.module.ts`:
- Import: `import { QuickCommerceModule } from './modules/quick-commerce/quick-commerce.module';`
- Add `QuickCommerceModule` to the imports array after `PharmacyModule`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd apps/api && npx vitest run test/qc-express-config.e2e-spec.ts --reporter=verbose 2>&1 | tail -30`
Expected: 6 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/modules/quick-commerce/ apps/api/src/app.module.ts apps/api/test/qc-express-config.e2e-spec.ts
git commit -m "feat(quick-commerce): add ExpressConfigService with zone/branch config and eligibility check"
```

---

## Task 5: InventoryService

**Files:**
- Modify: `apps/api/src/modules/quick-commerce/services/inventory.service.ts`
- Create: `apps/api/test/qc-inventory.e2e-spec.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/test/qc-inventory.e2e-spec.ts`:

```typescript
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

describe('QuickCommerce Inventory (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let vendorId: string;
  let branchId: string;
  let productId: string;
  let productAvailabilityId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(mockSms)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    // Setup: tenant + vendor + branch + product + availability
    slug = `qc-inv-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'QC Inventory Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // Vendor
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Dark Store', nameAr: 'متجر مظلم', type: 'GROCERY' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    // Branch
    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Dark Store Branch', nameAr: 'فرع المتجر', latitude: 30.0444, longitude: 31.2357 })
      .expect(201);
    branchId = branchRes.body.data.id;

    // Category + Product
    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Groceries', nameAr: 'بقالة', vendorId })
      .expect(201);

    const prodRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categoryId: catRes.body.data.id, vendorId,
        nameEn: 'Water Bottle', nameAr: 'زجاجة مياه',
        basePrice: 5,
      })
      .expect(201);
    productId = prodRes.body.data.id;

    // Create ProductAvailability with initial stock
    const pa = await prisma.productAvailability.create({
      data: {
        productId,
        branchId,
        isAvailable: true,
        stockQty: 100,
        lowStockThreshold: 10,
      },
    });
    productAvailabilityId = pa.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('POST /receive — receive stock increases quantity', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/quick-commerce/inventory/branches/${branchId}/receive`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productId, quantity: 50 })
      .expect(201);

    expect(res.body.data.stockQty).toBe(150);
    expect(res.body.data.availableQty).toBe(150);
  });

  it('POST /write-off — write off decreases quantity', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/quick-commerce/inventory/branches/${branchId}/write-off`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productId, quantity: 20, reason: 'Expired' })
      .expect(201);

    expect(res.body.data.stockQty).toBe(130);
  });

  it('POST /audit — audit corrects stock', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/quick-commerce/inventory/branches/${branchId}/audit`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productId, actualQty: 125 })
      .expect(201);

    expect(res.body.data.stockQty).toBe(125);
    expect(res.body.data.lastAuditedAt).toBeDefined();
  });

  it('GET /stock — get stock levels', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/inventory/branches/${branchId}/stock`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].stockQty).toBe(125);
    expect(res.body.data[0].availableQty).toBeDefined();
  });

  it('GET /stock/:productId — single product stock', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/inventory/branches/${branchId}/stock/${productId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.productId).toBe(productId);
    expect(res.body.data.stockQty).toBe(125);
  });

  it('GET /low-stock — items below threshold', async () => {
    // Set stock to 8 (below threshold of 10)
    await prisma.productAvailability.update({
      where: { id: productAvailabilityId },
      data: { stockQty: 8 },
    });

    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/inventory/branches/${branchId}/low-stock`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].isLowStock).toBe(true);

    // Reset stock for following tests
    await prisma.productAvailability.update({
      where: { id: productAvailabilityId },
      data: { stockQty: 125 },
    });
  });

  it('GET /adjustments — adjustment history', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/inventory/adjustments?branchId=${branchId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(3); // receive + write-off + audit
  });

  it('reserve — insufficient stock fails', async () => {
    const { InventoryService } = await import(
      '../src/modules/quick-commerce/services/inventory.service'
    );
    const inventoryService = app.get(InventoryService);

    await expect(
      inventoryService.reserveStock(branchId, [{ productId, qty: 9999 }]),
    ).rejects.toThrow('Insufficient stock');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/qc-inventory.e2e-spec.ts --reporter=verbose 2>&1 | tail -20`
Expected: FAIL — InventoryService has no methods.

- [ ] **Step 3: Implement InventoryService**

Replace the stub `apps/api/src/modules/quick-commerce/services/inventory.service.ts` with:

```typescript
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma, AdjustmentType } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  StockItemResponseDto,
  AdjustmentResponseDto,
} from '../dto/inventory.dto';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
    private readonly notifications: NotificationsService,
  ) {}

  async getStock(
    branchId: string,
    productId?: string,
    page = 1,
    limit = 20,
  ): Promise<{ data: StockItemResponseDto[]; total: number }> {
    const where: Prisma.ProductAvailabilityWhereInput = {
      branchId,
      ...(productId && { productId }),
    };
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.productAvailability.findMany({
        where,
        skip,
        take: limit,
        include: { product: { select: { nameEn: true, nameAr: true } } },
      }),
      this.prisma.productAvailability.count({ where }),
    ]);

    return {
      data: items.map((i) => this.toStockDto(i)),
      total,
    };
  }

  async getStockByProduct(
    branchId: string,
    productId: string,
  ): Promise<StockItemResponseDto> {
    const item = await this.prisma.productAvailability.findUnique({
      where: { productId_branchId: { productId, branchId } },
      include: { product: { select: { nameEn: true, nameAr: true } } },
    });
    if (!item) throw new NotFoundException('Product availability not found');
    return this.toStockDto(item);
  }

  async receiveStock(
    branchId: string,
    productId: string,
    quantity: number,
    performedBy: string,
  ): Promise<StockItemResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const pa = await tx.productAvailability.findUnique({
        where: { productId_branchId: { productId, branchId } },
        include: { product: { select: { nameEn: true, nameAr: true } } },
      });
      if (!pa) throw new NotFoundException('Product availability not found');

      const before = pa.stockQty ?? 0;
      const after = before + quantity;

      await tx.productAvailability.update({
        where: { id: pa.id },
        data: { stockQty: after, isAvailable: after > 0 },
      });

      const tenantId = this.requireTenant();
      await tx.inventoryAdjustment.create({
        data: {
          tenantId,
          productAvailabilityId: pa.id,
          type: AdjustmentType.RECEIVE,
          quantityChange: quantity,
          quantityBefore: before,
          quantityAfter: after,
          performedBy,
        },
      });

      return this.toStockDto({ ...pa, stockQty: after });
    });
  }

  async writeOff(
    branchId: string,
    productId: string,
    quantity: number,
    reason: string,
    performedBy: string,
  ): Promise<StockItemResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const pa = await tx.productAvailability.findUnique({
        where: { productId_branchId: { productId, branchId } },
        include: { product: { select: { nameEn: true, nameAr: true } } },
      });
      if (!pa) throw new NotFoundException('Product availability not found');

      const before = pa.stockQty ?? 0;
      if (quantity > before) {
        throw new BadRequestException(`Cannot write off ${quantity}, only ${before} in stock`);
      }
      const after = before - quantity;

      await tx.productAvailability.update({
        where: { id: pa.id },
        data: { stockQty: after, isAvailable: after > 0 },
      });

      const tenantId = this.requireTenant();
      await tx.inventoryAdjustment.create({
        data: {
          tenantId,
          productAvailabilityId: pa.id,
          type: AdjustmentType.WRITE_OFF,
          quantityChange: -quantity,
          quantityBefore: before,
          quantityAfter: after,
          reason,
          performedBy,
        },
      });

      return this.toStockDto({ ...pa, stockQty: after });
    });
  }

  async reserveStock(
    branchId: string,
    items: { productId: string; qty: number }[],
    orderId?: string,
  ): Promise<void> {
    const tenantId = this.requireTenant();

    await this.prisma.$transaction(async (tx) => {
      for (const item of items) {
        const pa = await tx.productAvailability.findUnique({
          where: { productId_branchId: { productId: item.productId, branchId } },
        });
        if (!pa) throw new NotFoundException(`Availability not found for product ${item.productId}`);

        const available = (pa.stockQty ?? 0) - (pa.reservedQty ?? 0);
        if (available < item.qty) {
          throw new BadRequestException(
            `Insufficient stock for product ${item.productId}: available=${available}, requested=${item.qty}`,
          );
        }

        const newReserved = (pa.reservedQty ?? 0) + item.qty;
        await tx.productAvailability.update({
          where: { id: pa.id },
          data: { reservedQty: newReserved },
        });

        await tx.inventoryAdjustment.create({
          data: {
            tenantId,
            productAvailabilityId: pa.id,
            type: AdjustmentType.RESERVATION,
            quantityChange: -item.qty,
            quantityBefore: (pa.stockQty ?? 0) - (pa.reservedQty ?? 0),
            quantityAfter: (pa.stockQty ?? 0) - newReserved,
            referenceId: orderId,
          },
        });
      }
    });
  }

  async releaseStock(
    branchId: string,
    items: { productId: string; qty: number }[],
    orderId?: string,
  ): Promise<void> {
    const tenantId = this.requireTenant();

    await this.prisma.$transaction(async (tx) => {
      for (const item of items) {
        const pa = await tx.productAvailability.findUnique({
          where: { productId_branchId: { productId: item.productId, branchId } },
        });
        if (!pa) continue;

        const newReserved = Math.max(0, (pa.reservedQty ?? 0) - item.qty);
        await tx.productAvailability.update({
          where: { id: pa.id },
          data: { reservedQty: newReserved },
        });

        await tx.inventoryAdjustment.create({
          data: {
            tenantId,
            productAvailabilityId: pa.id,
            type: AdjustmentType.RELEASE,
            quantityChange: item.qty,
            quantityBefore: (pa.stockQty ?? 0) - (pa.reservedQty ?? 0),
            quantityAfter: (pa.stockQty ?? 0) - newReserved,
            referenceId: orderId,
          },
        });
      }
    });
  }

  async auditStock(
    branchId: string,
    productId: string,
    actualQty: number,
    performedBy: string,
  ): Promise<StockItemResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const pa = await tx.productAvailability.findUnique({
        where: { productId_branchId: { productId, branchId } },
        include: { product: { select: { nameEn: true, nameAr: true } } },
      });
      if (!pa) throw new NotFoundException('Product availability not found');

      const before = pa.stockQty ?? 0;
      const diff = actualQty - before;

      await tx.productAvailability.update({
        where: { id: pa.id },
        data: {
          stockQty: actualQty,
          reservedQty: 0,
          lastAuditedAt: new Date(),
          isAvailable: actualQty > 0,
        },
      });

      const tenantId = this.requireTenant();
      await tx.inventoryAdjustment.create({
        data: {
          tenantId,
          productAvailabilityId: pa.id,
          type: AdjustmentType.AUDIT_CORRECTION,
          quantityChange: diff,
          quantityBefore: before,
          quantityAfter: actualQty,
          performedBy,
          reason: `Audit correction: physical count = ${actualQty}`,
        },
      });

      return this.toStockDto({
        ...pa,
        stockQty: actualQty,
        reservedQty: 0,
        lastAuditedAt: new Date(),
      });
    });
  }

  async getLowStockItems(branchId: string): Promise<StockItemResponseDto[]> {
    const items = await this.prisma.productAvailability.findMany({
      where: {
        branchId,
        lowStockThreshold: { not: null },
      },
      include: { product: { select: { nameEn: true, nameAr: true } } },
    });

    return items
      .filter((i) => {
        const available = (i.stockQty ?? 0) - (i.reservedQty ?? 0);
        return i.lowStockThreshold !== null && available <= i.lowStockThreshold;
      })
      .map((i) => this.toStockDto(i));
  }

  async getAdjustments(
    query: {
      branchId?: string;
      productId?: string;
      type?: AdjustmentType;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: AdjustmentResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.InventoryAdjustmentWhereInput = {
      tenantId,
      ...(query.type && { type: query.type }),
      ...(query.from && { createdAt: { gte: new Date(query.from) } }),
      ...(query.to && { createdAt: { ...((query.from ? { gte: new Date(query.from) } : {}) as any), lte: new Date(query.to) } }),
      ...(query.branchId && {
        productAvailability: { branchId: query.branchId },
      }),
      ...(query.productId && {
        productAvailability: {
          ...(query.branchId && { branchId: query.branchId }),
          productId: query.productId,
        },
      }),
    };

    const [items, total] = await Promise.all([
      this.prisma.inventoryAdjustment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.inventoryAdjustment.count({ where }),
    ]);

    return {
      data: items.map((i) => ({
        id: i.id,
        type: i.type,
        quantityChange: i.quantityChange,
        quantityBefore: i.quantityBefore,
        quantityAfter: i.quantityAfter,
        reason: i.reason,
        referenceId: i.referenceId,
        performedBy: i.performedBy,
        createdAt: i.createdAt.toISOString(),
      })),
      total,
    };
  }

  @Cron('0 8 * * *')
  async lowStockDigest(): Promise<void> {
    this.logger.log('Running low-stock digest cron');

    const branches = await this.prisma.vendorBranch.findMany({
      where: { isExpressEnabled: true, deletedAt: null },
      select: { id: true, tenantId: true, vendorId: true, nameEn: true },
    });

    for (const branch of branches) {
      const lowItems = await this.getLowStockItems(branch.id);
      if (lowItems.length === 0) continue;

      const vendor = await this.prisma.vendor.findUnique({
        where: { id: branch.vendorId },
        select: { ownerId: true },
      });
      if (!vendor?.ownerId) continue;

      await this.notifications.create({
        tenantId: branch.tenantId,
        userId: vendor.ownerId,
        type: 'SYSTEM',
        titleEn: `Low Stock Alert: ${branch.nameEn}`,
        titleAr: `تنبيه مخزون منخفض: ${branch.nameEn}`,
        bodyEn: `${lowItems.length} item(s) below threshold`,
        bodyAr: `${lowItems.length} منتج(ات) أقل من الحد الأدنى`,
        dataJson: { branchId: branch.id, lowStockCount: lowItems.length },
      });
    }
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toStockDto(item: {
    id: string;
    productId: string;
    branchId: string;
    stockQty: number | null;
    reservedQty?: number | null;
    lowStockThreshold?: number | null;
    lastAuditedAt?: Date | null;
    product?: { nameEn: string; nameAr: string };
  }): StockItemResponseDto {
    const stockQty = item.stockQty ?? 0;
    const reservedQty = item.reservedQty ?? 0;
    const available = stockQty - reservedQty;
    const threshold = item.lowStockThreshold ?? null;

    return {
      productAvailabilityId: item.id,
      productId: item.productId,
      productNameEn: item.product?.nameEn ?? '',
      productNameAr: item.product?.nameAr ?? '',
      branchId: item.branchId,
      stockQty,
      reservedQty,
      availableQty: available,
      lowStockThreshold: threshold,
      isLowStock: threshold !== null && available <= threshold,
      lastAuditedAt: item.lastAuditedAt?.toISOString() ?? null,
    };
  }
}
```

- [ ] **Step 4: Add inventory endpoints to controller**

Add to `apps/api/src/modules/quick-commerce/quick-commerce.controller.ts` — import InventoryService in the constructor, add inventory DTOs import, then add these endpoints:

```typescript
// Add to constructor:
private readonly inventory: InventoryService,

// Add imports at top:
import { InventoryService } from './services/inventory.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  ReceiveStockDto,
  WriteOffStockDto,
  AuditStockDto,
  StockQueryDto,
  AdjustmentQueryDto,
} from './dto/inventory.dto';

// Add endpoints:

  // ─── Inventory ───

  @Get('inventory/branches/:branchId/stock')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Get stock levels for branch' })
  async getStock(
    @Param('branchId') branchId: string,
    @Query() query: StockQueryDto,
  ) {
    const result = await this.inventory.getStock(branchId, query.productId, query.page, query.limit);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('inventory/branches/:branchId/stock/:productId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Get single product stock' })
  async getProductStock(
    @Param('branchId') branchId: string,
    @Param('productId') productId: string,
  ) {
    return { data: await this.inventory.getStockByProduct(branchId, productId) };
  }

  @Post('inventory/branches/:branchId/receive')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Receive stock shipment' })
  async receiveStock(
    @Param('branchId') branchId: string,
    @Body() dto: ReceiveStockDto,
    @CurrentUser() user: { id: string },
  ) {
    return { data: await this.inventory.receiveStock(branchId, dto.productId, dto.quantity, user.id) };
  }

  @Post('inventory/branches/:branchId/write-off')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Write off stock' })
  async writeOffStock(
    @Param('branchId') branchId: string,
    @Body() dto: WriteOffStockDto,
    @CurrentUser() user: { id: string },
  ) {
    return { data: await this.inventory.writeOff(branchId, dto.productId, dto.quantity, dto.reason, user.id) };
  }

  @Post('inventory/branches/:branchId/audit')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Audit stock correction' })
  async auditStock(
    @Param('branchId') branchId: string,
    @Body() dto: AuditStockDto,
    @CurrentUser() user: { id: string },
  ) {
    return { data: await this.inventory.auditStock(branchId, dto.productId, dto.actualQty, user.id) };
  }

  @Get('inventory/branches/:branchId/low-stock')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Get low-stock items' })
  async getLowStock(@Param('branchId') branchId: string) {
    return { data: await this.inventory.getLowStockItems(branchId) };
  }

  @Get('inventory/adjustments')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Get adjustment history' })
  async getAdjustments(@Query() query: AdjustmentQueryDto) {
    const result = await this.inventory.getAdjustments(query);
    return { data: result.data, meta: { total: result.total } };
  }
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd apps/api && npx vitest run test/qc-inventory.e2e-spec.ts --reporter=verbose 2>&1 | tail -30`
Expected: 8 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/modules/quick-commerce/ apps/api/test/qc-inventory.e2e-spec.ts
git commit -m "feat(quick-commerce): add InventoryService with stock management and low-stock cron"
```

---

## Task 6: BatchDispatchService

**Files:**
- Modify: `apps/api/src/modules/quick-commerce/services/batch-dispatch.service.ts`
- Create: `apps/api/test/qc-batch-dispatch.e2e-spec.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/test/qc-batch-dispatch.e2e-spec.ts`:

```typescript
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

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) throw new Error(`Could not extract OTP code from: ${body}`);
  return match[1];
}

describe('QuickCommerce Batch Dispatch (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let driverToken: string;
  let driverUserId: string;
  let driverProfileId: string;
  let zoneId: string;
  let vendorId: string;
  let branchId: string;
  let batchId: string;
  let orderId1: string;
  let orderId2: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(mockSms)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    // Setup tenant
    slug = `qc-batch-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'QC Batch Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // Country + City + Zone
    const countryRes = await request(app.getHttpServer())
      .post('/api/v1/geography/countries')
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'EG', nameEn: 'Egypt', nameAr: 'مصر', currency: 'EGP', vatPercent: 14, phonePrefix: '+20' })
      .expect(201);

    const cityRes = await request(app.getHttpServer())
      .post('/api/v1/geography/cities')
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ countryId: countryRes.body.data.id, code: 'CAI', nameEn: 'Cairo', nameAr: 'القاهرة', centerLat: 30.0444, centerLng: 31.2357 })
      .expect(201);

    const zoneRes = await request(app.getHttpServer())
      .post('/api/v1/geography/zones')
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({
        cityId: cityRes.body.data.id, code: 'CAI-C', nameEn: 'Cairo Central', nameAr: 'وسط القاهرة',
        baseDeliveryFee: 15,
        polygon: { type: 'Polygon', coordinates: [[[31.20, 30.00], [31.30, 30.00], [31.30, 30.10], [31.20, 30.10], [31.20, 30.00]]] },
      })
      .expect(201);
    zoneId = zoneRes.body.data.id;

    // Enable express on zone
    await request(app.getHttpServer())
      .patch(`/api/v1/quick-commerce/express/zones/${zoneId}`)
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ isExpressEnabled: true, expressMaxRadiusKm: 10 })
      .expect(200);

    // Vendor + Branch
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Batch Grocery', nameAr: 'بقالة باتش', type: 'GROCERY' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Main', nameAr: 'الرئيسي', latitude: 30.0444, longitude: 31.2357, deliveryZoneId: zoneId })
      .expect(201);
    branchId = branchRes.body.data.id;

    // Enable express on branch
    await request(app.getHttpServer())
      .patch(`/api/v1/quick-commerce/express/branches/${branchId}`)
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ isExpressEnabled: true, expressDeliveryMins: 25, expressSurcharge: 8 })
      .expect(200);

    // Create driver via OTP
    await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug).set('X-Client-App', 'driver-mobile')
      .send({ phone: '+201088880001', purpose: 'LOGIN' })
      .expect(201);

    const driverOtp = mockSms.lastCode;
    const driverVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug).set('X-Client-App', 'driver-mobile')
      .send({ phone: '+201088880001', code: driverOtp, purpose: 'LOGIN' })
      .expect(201);
    driverToken = driverVerifyRes.body.data.accessToken;
    driverUserId = driverVerifyRes.body.data.user.id;

    // Create driver profile (APPROVED, ONLINE, with location in zone)
    const dp = await prisma.driverProfile.create({
      data: {
        tenantId,
        userId: driverUserId,
        status: 'APPROVED',
        availability: 'ONLINE',
        currentLat: 30.05,
        currentLng: 31.24,
        zoneId,
      },
    });
    driverProfileId = dp.id;

    // Create 2 orders directly in DB for batch testing
    orderId1 = (await prisma.order.create({
      data: {
        tenantId, orderNumber: `ORD-BATCH-1-${Date.now()}`,
        userId: driverVerifyRes.body.data.user.id, vendorId, branchId,
        status: 'ACCEPTED', subtotal: 100, deliveryFee: 15, tax: 14, total: 129,
        isExpress: true, expressSurcharge: 8,
      },
    })).id;

    orderId2 = (await prisma.order.create({
      data: {
        tenantId, orderNumber: `ORD-BATCH-2-${Date.now()}`,
        userId: driverVerifyRes.body.data.user.id, vendorId, branchId,
        status: 'ACCEPTED', subtotal: 80, deliveryFee: 15, tax: 11.2, total: 106.2,
        isExpress: true, expressSurcharge: 8,
      },
    })).id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('creates batch for first express order', async () => {
    const { BatchDispatchService } = await import(
      '../src/modules/quick-commerce/services/batch-dispatch.service'
    );
    const batchService = app.get(BatchDispatchService);
    const batch = await batchService.findOrCreateBatch(orderId1, zoneId, tenantId);

    expect(batch).toBeDefined();
    expect(batch.status).toBe('PENDING');
    expect(batch.zoneId).toBe(zoneId);
    batchId = batch.id;
  });

  it('second order joins existing batch', async () => {
    const { BatchDispatchService } = await import(
      '../src/modules/quick-commerce/services/batch-dispatch.service'
    );
    const batchService = app.get(BatchDispatchService);
    const batch = await batchService.findOrCreateBatch(orderId2, zoneId, tenantId);

    expect(batch.id).toBe(batchId);
  });

  it('assign batch to nearest driver', async () => {
    const { BatchDispatchService } = await import(
      '../src/modules/quick-commerce/services/batch-dispatch.service'
    );
    const batchService = app.get(BatchDispatchService);
    await batchService.assignBatch(batchId, tenantId);

    const batch = await prisma.riderBatch.findUnique({ where: { id: batchId } });
    expect(batch?.status).toBe('ASSIGNED');
  });

  it('driver accepts batch — all orders get driver', async () => {
    const { BatchDispatchService } = await import(
      '../src/modules/quick-commerce/services/batch-dispatch.service'
    );
    const batchService = app.get(BatchDispatchService);
    await batchService.driverRespondBatch(driverUserId, batchId, true, tenantId);

    const batch = await prisma.riderBatch.findUnique({ where: { id: batchId } });
    expect(batch?.status).toBe('IN_PROGRESS');
    expect(batch?.driverId).toBe(driverProfileId);

    const order1 = await prisma.order.findUnique({ where: { id: orderId1 } });
    expect(order1?.driverId).toBe(driverUserId);
  });

  it('GET /batches/:batchId — batch details', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/batches/${batchId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(batchId);
    expect(res.body.data.status).toBe('IN_PROGRESS');
    expect(res.body.data.orders).toBeDefined();
  });

  it('complete individual order in batch', async () => {
    const { BatchDispatchService } = await import(
      '../src/modules/quick-commerce/services/batch-dispatch.service'
    );
    const batchService = app.get(BatchDispatchService);
    const result = await batchService.completeBatchOrder(batchId, orderId1, tenantId);

    expect(result.batchCompleted).toBe(false);
    const order = await prisma.order.findUnique({ where: { id: orderId1 } });
    expect(order?.status).toBe('DELIVERED');
  });

  it('complete last order completes batch', async () => {
    const { BatchDispatchService } = await import(
      '../src/modules/quick-commerce/services/batch-dispatch.service'
    );
    const batchService = app.get(BatchDispatchService);
    const result = await batchService.completeBatchOrder(batchId, orderId2, tenantId);

    expect(result.batchCompleted).toBe(true);
    const batch = await prisma.riderBatch.findUnique({ where: { id: batchId } });
    expect(batch?.status).toBe('COMPLETED');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/qc-batch-dispatch.e2e-spec.ts --reporter=verbose 2>&1 | tail -20`
Expected: FAIL — BatchDispatchService has no methods.

- [ ] **Step 3: Implement BatchDispatchService**

Replace the stub `apps/api/src/modules/quick-commerce/services/batch-dispatch.service.ts`:

```typescript
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma, BatchStatus, DispatchStatus, DriverAvailability, OrderStatus } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';

const OFFER_TIMEOUT_SECONDS = 30;
const MAX_BATCH_ATTEMPTS = 5;
const BATCH_COLLECTION_WINDOW_MS = 2 * 60 * 1000;
const STALE_BATCH_MINUTES = 5;

@Injectable()
export class BatchDispatchService {
  private readonly logger = new Logger(BatchDispatchService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findOrCreateBatch(
    orderId: string,
    zoneId: string,
    tenantId: string,
  ) {
    // Find existing PENDING batch in same zone with room
    const existing = await this.prisma.riderBatch.findFirst({
      where: {
        tenantId,
        zoneId,
        status: BatchStatus.PENDING,
      },
      include: { assignments: { select: { id: true } } },
    });

    if (existing && existing.assignments.length < existing.maxOrders) {
      // Add order's dispatch to this batch
      await this.prisma.dispatchAssignment.create({
        data: {
          tenantId,
          orderId,
          status: DispatchStatus.SEARCHING,
          batchId: existing.id,
          attempt: 1,
        },
      });

      // Check if batch is now full — auto-assign
      if (existing.assignments.length + 1 >= existing.maxOrders) {
        setTimeout(() => this.assignBatch(existing.id, tenantId).catch(() => {}), 0);
      }

      return existing;
    }

    // Create new batch
    const batch = await this.prisma.riderBatch.create({
      data: { tenantId, zoneId, status: BatchStatus.PENDING },
    });

    await this.prisma.dispatchAssignment.create({
      data: {
        tenantId,
        orderId,
        status: DispatchStatus.SEARCHING,
        batchId: batch.id,
        attempt: 1,
      },
    });

    // Schedule auto-assign after collection window
    setTimeout(async () => {
      const current = await this.prisma.riderBatch.findUnique({ where: { id: batch.id } });
      if (current?.status === BatchStatus.PENDING) {
        await this.assignBatch(batch.id, tenantId).catch((e) =>
          this.logger.warn(`Auto-assign failed for batch ${batch.id}: ${e.message}`),
        );
      }
    }, BATCH_COLLECTION_WINDOW_MS);

    return batch;
  }

  async assignBatch(batchId: string, tenantId: string): Promise<void> {
    const batch = await this.prisma.riderBatch.findUnique({
      where: { id: batchId },
      include: {
        assignments: {
          include: {
            order: {
              select: { id: true, branchId: true },
              },
          },
        },
      },
    });
    if (!batch) throw new NotFoundException(`Batch ${batchId} not found`);
    if (batch.status !== BatchStatus.PENDING) return;

    // Get branch location from first order
    const firstOrder = batch.assignments[0]?.order;
    if (!firstOrder?.branchId) throw new BadRequestException('No branch on batch orders');

    const branch = await this.prisma.vendorBranch.findUnique({
      where: { id: firstOrder.branchId },
      select: { latitude: true, longitude: true },
    });
    if (!branch) throw new NotFoundException('Branch not found');

    await this.optimizeRoute(batchId, Number(branch.latitude), Number(branch.longitude));

    // Find nearest driver using PostGIS (same pattern as DispatchService)
    const excludeIds: string[] = [];
    const drivers = await this.prisma.$queryRaw<
      { id: string; userId: string; distanceKm: number }[]
    >`
      SELECT
        dp.id,
        dp."userId",
        ST_Distance(
          ST_SetSRID(ST_MakePoint(dp."currentLng"::float8, dp."currentLat"::float8), 4326)::geography,
          ST_SetSRID(ST_MakePoint(${Number(branch.longitude)}::float8, ${Number(branch.latitude)}::float8), 4326)::geography
        ) / 1000.0 AS "distanceKm"
      FROM driver_profiles dp
      WHERE dp."tenantId" = ${tenantId}
        AND dp.availability = 'ONLINE'
        AND dp.status = 'APPROVED'
        AND dp."currentLat" IS NOT NULL
        AND dp."currentLng" IS NOT NULL
      ORDER BY "distanceKm" ASC
      LIMIT 1
    `;

    if (drivers.length === 0) {
      this.logger.warn(`No drivers available for batch ${batchId}`);
      return;
    }

    const driver = drivers[0];

    await this.prisma.$transaction(async (tx) => {
      await tx.riderBatch.update({
        where: { id: batchId },
        data: { status: BatchStatus.ASSIGNED },
      });

      // Update all dispatch assignments to OFFERED
      await tx.dispatchAssignment.updateMany({
        where: { batchId, status: DispatchStatus.SEARCHING },
        data: {
          driverId: driver.id,
          status: DispatchStatus.OFFERED,
          offeredAt: new Date(),
          expiresAt: new Date(Date.now() + OFFER_TIMEOUT_SECONDS * 1000),
          distanceKm: driver.distanceKm,
        },
      });

      await tx.driverProfile.update({
        where: { id: driver.id },
        data: { availability: DriverAvailability.BUSY },
      });
    });
  }

  async driverRespondBatch(
    driverUserId: string,
    batchId: string,
    accept: boolean,
    tenantId: string,
  ): Promise<void> {
    const driverProfile = await this.prisma.driverProfile.findUnique({
      where: { userId: driverUserId },
    });
    if (!driverProfile) throw new NotFoundException('Driver profile not found');

    const batch = await this.prisma.riderBatch.findFirst({
      where: { id: batchId, tenantId, status: BatchStatus.ASSIGNED },
      include: { assignments: { select: { id: true, orderId: true } } },
    });
    if (!batch) throw new NotFoundException('Batch not found or not assigned');

    if (accept) {
      await this.prisma.$transaction(async (tx) => {
        await tx.riderBatch.update({
          where: { id: batchId },
          data: { status: BatchStatus.IN_PROGRESS, driverId: driverProfile.id, assignedAt: new Date() },
        });

        await tx.dispatchAssignment.updateMany({
          where: { batchId, status: DispatchStatus.OFFERED },
          data: { status: DispatchStatus.ACCEPTED, respondedAt: new Date() },
        });

        // Set driver on all orders in batch
        for (const assignment of batch.assignments) {
          await tx.order.update({
            where: { id: assignment.orderId },
            data: { driverId: driverProfile.userId },
          });
        }
      });
    } else {
      // Reject — release driver, retry
      await this.prisma.$transaction(async (tx) => {
        await tx.dispatchAssignment.updateMany({
          where: { batchId, status: DispatchStatus.OFFERED },
          data: { status: DispatchStatus.REJECTED, respondedAt: new Date(), note: 'Rejected by driver' },
        });

        await tx.driverProfile.update({
          where: { id: driverProfile.id },
          data: { availability: DriverAvailability.ONLINE },
        });

        await tx.riderBatch.update({
          where: { id: batchId },
          data: { status: BatchStatus.PENDING },
        });
      });

      // Re-create dispatch assignments for retry
      const currentAttempt = await this.prisma.dispatchAssignment.count({
        where: { batchId },
      });
      if (currentAttempt / batch.assignments.length < MAX_BATCH_ATTEMPTS) {
        for (const assignment of batch.assignments) {
          await this.prisma.dispatchAssignment.create({
            data: {
              tenantId,
              orderId: assignment.orderId,
              status: DispatchStatus.SEARCHING,
              batchId,
              attempt: Math.floor(currentAttempt / batch.assignments.length) + 1,
            },
          });
        }
        await this.assignBatch(batchId, tenantId).catch(() => {});
      }
    }
  }

  async completeBatchOrder(
    batchId: string,
    orderId: string,
    tenantId: string,
  ): Promise<{ batchCompleted: boolean }> {
    const batch = await this.prisma.riderBatch.findFirst({
      where: { id: batchId, tenantId, status: BatchStatus.IN_PROGRESS },
      include: { assignments: { where: { status: DispatchStatus.ACCEPTED }, select: { orderId: true } } },
    });
    if (!batch) throw new NotFoundException('Batch not found or not in progress');

    const orderInBatch = batch.assignments.some((a) => a.orderId === orderId);
    if (!orderInBatch) throw new BadRequestException('Order is not in this batch');

    const now = new Date();
    await this.prisma.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.DELIVERED, deliveredAt: now },
    });

    await this.prisma.orderStatusHistory.create({
      data: {
        orderId,
        fromStatus: OrderStatus.ON_THE_WAY,
        toStatus: OrderStatus.DELIVERED,
        note: 'Delivered via batch dispatch',
      },
    });

    // Check if all orders in batch are delivered
    const remainingOrders = await this.prisma.order.count({
      where: {
        id: { in: batch.assignments.map((a) => a.orderId) },
        status: { not: OrderStatus.DELIVERED },
      },
    });

    if (remainingOrders === 0) {
      await this.prisma.riderBatch.update({
        where: { id: batchId },
        data: { status: BatchStatus.COMPLETED, completedAt: now },
      });

      // Release driver
      if (batch.driverId) {
        await this.prisma.driverProfile.update({
          where: { id: batch.driverId },
          data: { availability: DriverAvailability.ONLINE },
        });
      }

      return { batchCompleted: true };
    }

    return { batchCompleted: false };
  }

  async optimizeRoute(
    batchId: string,
    branchLat: number,
    branchLng: number,
  ): Promise<void> {
    const batch = await this.prisma.riderBatch.findUnique({
      where: { id: batchId },
      include: {
        assignments: {
          include: {
            order: {
              include: { address: { select: { latitude: true, longitude: true } } },
            },
          },
        },
      },
    });
    if (!batch) return;

    // Nearest-neighbor ordering from branch
    const stops = batch.assignments
      .filter((a) => a.order.address)
      .map((a) => ({
        orderId: a.orderId,
        lat: Number(a.order.address!.latitude),
        lng: Number(a.order.address!.longitude),
      }));

    if (stops.length === 0) return;

    const ordered: typeof stops = [];
    let currentLat = branchLat;
    let currentLng = branchLng;
    const remaining = [...stops];

    while (remaining.length > 0) {
      let nearestIdx = 0;
      let nearestDist = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const dist = Math.sqrt(
          (remaining[i].lat - currentLat) ** 2 + (remaining[i].lng - currentLng) ** 2,
        );
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestIdx = i;
        }
      }
      const next = remaining.splice(nearestIdx, 1)[0];
      ordered.push(next);
      currentLat = next.lat;
      currentLng = next.lng;
    }

    const routeJson = ordered.map((s, i) => ({
      orderId: s.orderId,
      lat: s.lat,
      lng: s.lng,
      sequence: i + 1,
    }));

    await this.prisma.riderBatch.update({
      where: { id: batchId },
      data: { routeJson },
    });
  }

  async getBatchById(batchId: string, tenantId: string) {
    const batch = await this.prisma.riderBatch.findFirst({
      where: { id: batchId, tenantId },
      include: {
        assignments: {
          where: { status: { in: [DispatchStatus.OFFERED, DispatchStatus.ACCEPTED] } },
          include: {
            order: {
              select: { id: true, orderNumber: true, status: true,
                address: { select: { latitude: true, longitude: true } } },
            },
          },
        },
        driver: { select: { id: true, userId: true, currentLat: true, currentLng: true } },
      },
    });
    if (!batch) throw new NotFoundException('Batch not found');

    const route = (batch.routeJson as any[]) ?? [];
    return {
      id: batch.id,
      tenantId: batch.tenantId,
      driverId: batch.driverId,
      zoneId: batch.zoneId,
      status: batch.status,
      maxOrders: batch.maxOrders,
      orderCount: batch.assignments.length,
      routeJson: batch.routeJson,
      assignedAt: batch.assignedAt?.toISOString() ?? null,
      completedAt: batch.completedAt?.toISOString() ?? null,
      createdAt: batch.createdAt.toISOString(),
      updatedAt: batch.updatedAt.toISOString(),
      orders: batch.assignments.map((a) => {
        const seq = route.find((r: any) => r.orderId === a.orderId)?.sequence ?? 0;
        return {
          orderId: a.order.id,
          orderNumber: a.order.orderNumber,
          status: a.order.status,
          deliveryLat: a.order.address ? Number(a.order.address.latitude) : null,
          deliveryLng: a.order.address ? Number(a.order.address.longitude) : null,
          sequence: seq,
        };
      }),
      driver: batch.driver
        ? {
            id: batch.driver.id,
            userId: batch.driver.userId,
            currentLat: batch.driver.currentLat ? Number(batch.driver.currentLat) : null,
            currentLng: batch.driver.currentLng ? Number(batch.driver.currentLng) : null,
          }
        : null,
    };
  }

  async listBatches(
    tenantId: string,
    query: { status?: BatchStatus; zoneId?: string; page?: number; limit?: number },
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.RiderBatchWhereInput = {
      tenantId,
      ...(query.status && { status: query.status }),
      ...(query.zoneId && { zoneId: query.zoneId }),
    };

    const [batches, total] = await Promise.all([
      this.prisma.riderBatch.findMany({
        where, skip, take: limit,
        orderBy: { createdAt: 'desc' },
        include: { assignments: { select: { id: true } } },
      }),
      this.prisma.riderBatch.count({ where }),
    ]);

    return {
      data: batches.map((b) => ({
        id: b.id,
        tenantId: b.tenantId,
        driverId: b.driverId,
        zoneId: b.zoneId,
        status: b.status,
        maxOrders: b.maxOrders,
        orderCount: b.assignments.length,
        routeJson: b.routeJson,
        assignedAt: b.assignedAt?.toISOString() ?? null,
        completedAt: b.completedAt?.toISOString() ?? null,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      })),
      total,
    };
  }

  async getMyBatch(driverUserId: string, tenantId: string) {
    const dp = await this.prisma.driverProfile.findUnique({ where: { userId: driverUserId } });
    if (!dp) throw new NotFoundException('Driver profile not found');

    const batch = await this.prisma.riderBatch.findFirst({
      where: {
        tenantId,
        driverId: dp.id,
        status: { in: [BatchStatus.ASSIGNED, BatchStatus.IN_PROGRESS] },
      },
    });
    if (!batch) return null;

    return this.getBatchById(batch.id, tenantId);
  }

  @Cron('*/1 * * * *')
  async staleBatchCleanup(): Promise<void> {
    const cutoff = new Date(Date.now() - STALE_BATCH_MINUTES * 60 * 1000);
    const staleBatches = await this.prisma.riderBatch.findMany({
      where: {
        status: BatchStatus.PENDING,
        createdAt: { lt: cutoff },
      },
    });

    for (const batch of staleBatches) {
      this.logger.warn(`Force-assigning stale batch ${batch.id}`);
      await this.assignBatch(batch.id, batch.tenantId).catch((e) =>
        this.logger.error(`Failed to force-assign batch ${batch.id}: ${e.message}`),
      );
    }
  }
}
```

- [ ] **Step 4: Add batch dispatch endpoints to controller**

Add to `apps/api/src/modules/quick-commerce/quick-commerce.controller.ts`:

```typescript
// Add imports:
import { Post, HttpCode, HttpStatus } from '@nestjs/common';
import { BatchDispatchService } from './services/batch-dispatch.service';
import { BatchRespondDto, BatchListQueryDto } from './dto/batch-dispatch.dto';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';

// Add to constructor:
private readonly batchDispatch: BatchDispatchService,
private readonly tenantCtx: TenantContextService,

// Add endpoints:

  // ─── Batch Dispatch ───

  @Get('batches')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'List batches' })
  async listBatches(@Query() query: BatchListQueryDto) {
    const tenantId = this.tenantCtx.getTenantId()!;
    const result = await this.batchDispatch.listBatches(tenantId, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('batches/my-batch')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Get my current batch' })
  async getMyBatch(@CurrentUser() user: { id: string }) {
    const tenantId = this.tenantCtx.getTenantId()!;
    return { data: await this.batchDispatch.getMyBatch(user.id, tenantId) };
  }

  @Get('batches/:batchId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.DRIVER)
  @ApiOperation({ summary: 'Get batch details' })
  async getBatch(@Param('batchId') batchId: string) {
    const tenantId = this.tenantCtx.getTenantId()!;
    return { data: await this.batchDispatch.getBatchById(batchId, tenantId) };
  }

  @Post('batches/:batchId/respond')
  @Roles(UserRole.DRIVER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept/reject batch' })
  async respondToBatch(
    @Param('batchId') batchId: string,
    @Body() dto: BatchRespondDto,
    @CurrentUser() user: { id: string },
  ) {
    const tenantId = this.tenantCtx.getTenantId()!;
    await this.batchDispatch.driverRespondBatch(user.id, batchId, dto.accept, tenantId);
    return { data: { success: true } };
  }

  @Post('batches/:batchId/orders/:orderId/complete')
  @Roles(UserRole.DRIVER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark order delivered in batch' })
  async completeBatchOrder(
    @Param('batchId') batchId: string,
    @Param('orderId') orderId: string,
  ) {
    const tenantId = this.tenantCtx.getTenantId()!;
    return { data: await this.batchDispatch.completeBatchOrder(batchId, orderId, tenantId) };
  }
```

- [ ] **Step 5: Run tests**

Run: `cd apps/api && npx vitest run test/qc-batch-dispatch.e2e-spec.ts --reporter=verbose 2>&1 | tail -30`
Expected: 7 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/modules/quick-commerce/ apps/api/test/qc-batch-dispatch.e2e-spec.ts
git commit -m "feat(quick-commerce): add BatchDispatchService with rider pooling and route optimization"
```

---

## Task 7: ExpressSlaService

**Files:**
- Modify: `apps/api/src/modules/quick-commerce/services/express-sla.service.ts`
- Create: `apps/api/test/qc-express-sla.e2e-spec.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/test/qc-express-sla.e2e-spec.ts`:

```typescript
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

describe('QuickCommerce Express SLA (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let vendorId: string;
  let branchId: string;
  let onTimeOrderId: string;
  let lateOrderId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(mockSms)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    slug = `qc-sla-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'QC SLA Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // Vendor + branch
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'SLA Test Store', nameAr: 'متجر SLA', type: 'GROCERY' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug).set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Main', nameAr: 'الرئيسي', latitude: 30.0444, longitude: 31.2357, expressDeliveryMins: 30, isExpressEnabled: true })
      .expect(201);
    branchId = branchRes.body.data.id;

    // On-time order: deadline is 1 hour from now
    onTimeOrderId = (await prisma.order.create({
      data: {
        tenantId, orderNumber: `ORD-SLA-1-${Date.now()}`,
        userId: signupRes.body.data.user.id, vendorId, branchId,
        status: 'ACCEPTED', subtotal: 100, deliveryFee: 15, tax: 14, total: 129,
        isExpress: true, expressSurcharge: 8,
        expressDeadlineAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    })).id;

    // Late order: deadline was 10 minutes ago
    lateOrderId = (await prisma.order.create({
      data: {
        tenantId, orderNumber: `ORD-SLA-2-${Date.now()}`,
        userId: signupRes.body.data.user.id, vendorId, branchId,
        status: 'ACCEPTED', subtotal: 80, deliveryFee: 15, tax: 11.2, total: 106.2,
        isExpress: true, expressSurcharge: 8,
        expressDeadlineAt: new Date(Date.now() - 10 * 60 * 1000),
      },
    })).id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('setDeadline — sets expressDeadlineAt on order', async () => {
    const { ExpressSlaService } = await import(
      '../src/modules/quick-commerce/services/express-sla.service'
    );
    const slaService = app.get(ExpressSlaService);

    const freshOrder = await prisma.order.create({
      data: {
        tenantId, orderNumber: `ORD-SLA-3-${Date.now()}`,
        userId: (await prisma.order.findUnique({ where: { id: onTimeOrderId } }))!.userId,
        vendorId, branchId,
        status: 'ACCEPTED', subtotal: 50, deliveryFee: 15, tax: 7, total: 72,
        isExpress: true, expressSurcharge: 8,
      },
    });

    await slaService.setDeadline(freshOrder.id);
    const updated = await prisma.order.findUnique({ where: { id: freshOrder.id } });
    expect(updated?.expressDeadlineAt).toBeDefined();
  });

  it('checkSla — on-time delivery', async () => {
    const { ExpressSlaService } = await import(
      '../src/modules/quick-commerce/services/express-sla.service'
    );
    const slaService = app.get(ExpressSlaService);

    // Simulate delivery
    await prisma.order.update({
      where: { id: onTimeOrderId },
      data: { status: 'DELIVERED', deliveredAt: new Date() },
    });

    await slaService.checkSla(onTimeOrderId);
    const order = await prisma.order.findUnique({ where: { id: onTimeOrderId } });
    expect(order?.isExpressOnTime).toBe(true);
  });

  it('checkSla — late delivery', async () => {
    const { ExpressSlaService } = await import(
      '../src/modules/quick-commerce/services/express-sla.service'
    );
    const slaService = app.get(ExpressSlaService);

    await prisma.order.update({
      where: { id: lateOrderId },
      data: { status: 'DELIVERED', deliveredAt: new Date() },
    });

    await slaService.checkSla(lateOrderId);
    const order = await prisma.order.findUnique({ where: { id: lateOrderId } });
    expect(order?.isExpressOnTime).toBe(false);
  });

  it('GET /sla/report — compliance report', async () => {
    const from = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/sla/report?from=${from}&to=${to}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.totalExpress).toBeGreaterThanOrEqual(2);
    expect(res.body.data.onTime).toBeGreaterThanOrEqual(1);
    expect(res.body.data.late).toBeGreaterThanOrEqual(1);
    expect(res.body.data.complianceRate).toBeDefined();
  });

  it('GET /sla/late-orders — paginated late orders', async () => {
    const from = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/sla/late-orders?from=${from}&to=${to}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].lateByMins).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/qc-express-sla.e2e-spec.ts --reporter=verbose 2>&1 | tail -20`
Expected: FAIL — ExpressSlaService has no methods.

- [ ] **Step 3: Implement ExpressSlaService**

Replace the stub `apps/api/src/modules/quick-commerce/services/express-sla.service.ts`:

```typescript
import { Injectable, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { SlaReportResponseDto, LateOrderResponseDto } from '../dto/batch-dispatch.dto';

@Injectable()
export class ExpressSlaService {
  private readonly logger = new Logger(ExpressSlaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
    private readonly notifications: NotificationsService,
  ) {}

  async setDeadline(orderId: string): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { branch: { select: { expressDeliveryMins: true } } },
    });
    if (!order) throw new NotFoundException(`Order ${orderId} not found`);
    if (!order.isExpress) return;

    const mins = order.branch?.expressDeliveryMins ?? 30;
    const deadline = new Date(Date.now() + mins * 60 * 1000);

    await this.prisma.order.update({
      where: { id: orderId },
      data: { expressDeadlineAt: deadline },
    });
  }

  async checkSla(orderId: string): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });
    if (!order || !order.isExpress || !order.expressDeadlineAt) return;

    const deliveredAt = order.deliveredAt ?? new Date();
    const isOnTime = deliveredAt <= order.expressDeadlineAt;

    await this.prisma.order.update({
      where: { id: orderId },
      data: { isExpressOnTime: isOnTime },
    });

    if (!isOnTime) {
      this.logger.warn(`Express SLA breach for order ${order.orderNumber}`);

      await this.prisma.logAudit('Order', 'SLA_BREACH' as any, orderId);

      // Notify tenant admins
      const admins = await this.prisma.user.findMany({
        where: { tenantId: order.tenantId, role: 'TENANT_ADMIN' },
        select: { id: true },
      });

      for (const admin of admins) {
        await this.notifications.create({
          tenantId: order.tenantId,
          userId: admin.id,
          type: 'SYSTEM',
          titleEn: `Express SLA Breach: ${order.orderNumber}`,
          titleAr: `تجاوز SLA: ${order.orderNumber}`,
          bodyEn: `Order ${order.orderNumber} was delivered late`,
          bodyAr: `تم تسليم الطلب ${order.orderNumber} متأخراً`,
          dataJson: { orderId: order.id },
        });
      }
    }
  }

  async getSlaReport(
    from: string,
    to: string,
  ): Promise<SlaReportResponseDto> {
    const tenantId = this.requireTenant();

    const where: Prisma.OrderWhereInput = {
      tenantId,
      isExpress: true,
      isExpressOnTime: { not: null },
      deliveredAt: { gte: new Date(from), lte: new Date(to) },
    };

    const [total, onTime] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.count({ where: { ...where, isExpressOnTime: true } }),
    ]);

    const late = total - onTime;
    const complianceRate = total > 0 ? Math.round((onTime / total) * 10000) / 100 : 100;

    return { totalExpress: total, onTime, late, complianceRate };
  }

  async getLateOrders(
    from: string,
    to: string,
    page = 1,
    limit = 20,
  ): Promise<{ data: LateOrderResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {
      tenantId,
      isExpress: true,
      isExpressOnTime: false,
      deliveredAt: { gte: new Date(from), lte: new Date(to) },
    };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { deliveredAt: 'desc' },
        select: {
          id: true,
          orderNumber: true,
          branchId: true,
          expressDeadlineAt: true,
          deliveredAt: true,
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data: orders.map((o) => {
        const deadline = o.expressDeadlineAt!;
        const delivered = o.deliveredAt!;
        const lateByMs = delivered.getTime() - deadline.getTime();
        return {
          orderId: o.id,
          orderNumber: o.orderNumber,
          branchId: o.branchId,
          expressDeadlineAt: deadline.toISOString(),
          deliveredAt: delivered.toISOString(),
          lateByMins: Math.round(lateByMs / 60000),
        };
      }),
      total,
    };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
```

- [ ] **Step 4: Add SLA endpoints to controller**

Add to `apps/api/src/modules/quick-commerce/quick-commerce.controller.ts`:

```typescript
// Add imports:
import { ExpressSlaService } from './services/express-sla.service';
import { SlaReportQueryDto, LateOrdersQueryDto } from './dto/batch-dispatch.dto';

// Add to constructor:
private readonly expressSla: ExpressSlaService,

// Add endpoints:

  // ─── SLA Reports ───

  @Get('sla/report')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Express SLA compliance report' })
  async getSlaReport(@Query() query: SlaReportQueryDto) {
    return { data: await this.expressSla.getSlaReport(query.from, query.to) };
  }

  @Get('sla/late-orders')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'List late express orders' })
  async getLateOrders(@Query() query: LateOrdersQueryDto) {
    const result = await this.expressSla.getLateOrders(query.from, query.to, query.page, query.limit);
    return { data: result.data, meta: { total: result.total } };
  }
```

- [ ] **Step 5: Run tests**

Run: `cd apps/api && npx vitest run test/qc-express-sla.e2e-spec.ts --reporter=verbose 2>&1 | tail -30`
Expected: 5 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/modules/quick-commerce/ apps/api/test/qc-express-sla.e2e-spec.ts
git commit -m "feat(quick-commerce): add ExpressSlaService with deadline tracking and compliance reports"
```

---

## Task 8: QuickCommerceHooksService + OrdersService Integration

**Files:**
- Modify: `apps/api/src/modules/quick-commerce/services/quick-commerce-hooks.service.ts`
- Modify: `apps/api/src/modules/orders/orders.module.ts`
- Modify: `apps/api/src/modules/orders/orders.service.ts`
- Modify: `apps/api/src/modules/orders/dto/order.dto.ts`

- [ ] **Step 1: Implement QuickCommerceHooksService**

Replace the stub `apps/api/src/modules/quick-commerce/services/quick-commerce-hooks.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { BatchDispatchService } from './batch-dispatch.service';
import { ExpressSlaService } from './express-sla.service';

@Injectable()
export class QuickCommerceHooksService {
  constructor(
    private readonly inventory: InventoryService,
    private readonly batchDispatch: BatchDispatchService,
    private readonly expressSla: ExpressSlaService,
  ) {}

  async onExpressOrderCreated(
    orderId: string,
    branchId: string,
    items: { productId: string; qty: number }[],
    zoneId: string,
    tenantId: string,
  ): Promise<void> {
    await this.inventory.reserveStock(branchId, items, orderId);
    await this.batchDispatch.findOrCreateBatch(orderId, zoneId, tenantId);
  }

  async onOrderCancelled(
    orderId: string,
    branchId: string,
    items: { productId: string; qty: number }[],
  ): Promise<void> {
    await this.inventory.releaseStock(branchId, items, orderId);
  }

  async onOrderAccepted(orderId: string): Promise<void> {
    await this.expressSla.setDeadline(orderId);
  }

  async onOrderDelivered(orderId: string): Promise<void> {
    await this.expressSla.checkSla(orderId);
  }
}
```

- [ ] **Step 2: Add isExpress to CreateOrderDto**

In `apps/api/src/modules/orders/dto/order.dto.ts`, add after the `prescriptionId` field:

```typescript
  @ApiPropertyOptional({ description: 'Request express delivery', default: false })
  @IsOptional()
  @IsBoolean()
  isExpress?: boolean;
```

Add `IsBoolean` to the class-validator import.

- [ ] **Step 3: Update OrdersModule to import QuickCommerceModule**

In `apps/api/src/modules/orders/orders.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { PharmacyModule } from '../pharmacy/pharmacy.module';
import { QuickCommerceModule } from '../quick-commerce/quick-commerce.module';

@Module({
  imports: [PharmacyModule, QuickCommerceModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
```

- [ ] **Step 4: Update OrdersService.createFromCart for express**

In `apps/api/src/modules/orders/orders.service.ts`:

Add import at top:
```typescript
import { QuickCommerceHooksService } from '../quick-commerce/services/quick-commerce-hooks.service';
import { ExpressConfigService } from '../quick-commerce/services/express-config.service';
```

Add to constructor:
```typescript
private readonly qcHooks: QuickCommerceHooksService,
private readonly expressConfig: ExpressConfigService,
```

In `createFromCart`, after the delivery fee calculation (after line ~110, after `if (zone) { deliveryFee = ... }`), add:

```typescript
    let expressSurcharge = 0;
    if (dto.isExpress) {
      const address = dto.addressId
        ? await this.prisma.customerAddress.findUnique({
            where: { id: dto.addressId },
            select: { latitude: true, longitude: true },
          })
        : null;

      if (!address) throw new BadRequestException('Address required for express orders');
      if (!cart.branchId) throw new BadRequestException('Branch required for express orders');

      const eligibility = await this.expressConfig.checkExpressEligibility(
        cart.branchId,
        Number(address.latitude),
        Number(address.longitude),
      );

      if (!eligibility.eligible) {
        throw new BadRequestException(eligibility.reason ?? 'Express delivery not available');
      }
      expressSurcharge = eligibility.surcharge ?? 0;
      deliveryFee += expressSurcharge;
    }
```

In the `order.create` data block, add these fields:
```typescript
          isExpress: dto.isExpress ?? false,
          expressSurcharge: dto.isExpress ? expressSurcharge : null,
```

After `await tx.cart.delete(...)` and before `return tx.order.findUniqueOrThrow(...)`, add:

```typescript
      return created;
    });

    // Fire express hooks after transaction completes
    if (dto.isExpress && order.branchId) {
      const branch = await this.prisma.vendorBranch.findUnique({
        where: { id: order.branchId },
        select: { deliveryZoneId: true },
      });
      if (branch?.deliveryZoneId) {
        const items = cart.items.map((i) => ({ productId: i.productId, qty: i.quantity }));
        await this.qcHooks.onExpressOrderCreated(
          order.id, order.branchId, items, branch.deliveryZoneId, tenantId,
        );
      }
    }
```

Note: this requires adjusting the existing transaction to capture the `created` order before deleting the cart. The transaction should return the created order, and the `findUniqueOrThrow` + hooks happen outside the transaction.

- [ ] **Step 5: Update OrdersService.updateStatus for express hooks**

In the `updateStatus` method, after the transaction (after `const updated = await this.prisma.$transaction(...)`, around line 332), add:

```typescript
    // Express SLA hooks
    if (updated.isExpress) {
      if (dto.status === 'ACCEPTED') {
        await this.qcHooks.onOrderAccepted(id).catch(() => {});
      }
      if (dto.status === 'DELIVERED') {
        await this.qcHooks.onOrderDelivered(id).catch(() => {});
      }
      if (dto.status === 'CANCELLED' && updated.branchId) {
        const items = await this.prisma.orderItem.findMany({
          where: { orderId: id },
          select: { productId: true, quantity: true },
        });
        await this.qcHooks.onOrderCancelled(
          id, updated.branchId, items.map((i) => ({ productId: i.productId, qty: i.quantity })),
        ).catch(() => {});
      }
    }
```

- [ ] **Step 6: Run all QC tests**

Run: `cd apps/api && npx vitest run test/qc-*.e2e-spec.ts --reporter=verbose 2>&1 | tail -40`
Expected: All ~26 tests PASS.

- [ ] **Step 7: Run existing order tests to verify no regressions**

Run: `cd apps/api && npx vitest run test/orders.e2e-spec.ts --reporter=verbose 2>&1 | tail -20`
Expected: All existing order tests PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/api/src/modules/quick-commerce/ apps/api/src/modules/orders/
git commit -m "feat(quick-commerce): integrate QuickCommerceHooksService with OrdersService lifecycle"
```

---

## Task 9: Full Integration Test + Regression Check

**Files:**
- All test files

- [ ] **Step 1: Run the complete test suite**

Run: `cd apps/api && npx vitest run --reporter=verbose 2>&1 | tail -60`
Expected: All tests pass (existing ~538 + new ~26 = ~564).

- [ ] **Step 2: Fix any failures**

If any tests fail, investigate and fix. Common issues:
- Prisma schema changes may require re-running `npx prisma db push && npx prisma generate`
- Import paths may need adjustment
- Notification service mock may need type updates

- [ ] **Step 3: Commit any fixes**

```bash
git add -A
git commit -m "test(quick-commerce): fix integration issues from full test suite run"
```

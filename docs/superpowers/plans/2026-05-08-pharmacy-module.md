# Pharmacy Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add prescription-based ordering to the Delivary platform — customers upload prescriptions to pharmacy vendors, pharmacists verify them, orders with prescription-required products go through an Rx verification flow, and tenant admins can view controlled substance reports.

**Architecture:** Standalone `PharmacyModule` in `src/modules/pharmacy/` following the existing controller → service → dto pattern. Prescription is an independent, reusable entity scoped to a vendor. Order creation checks for prescription-required products and links verified prescriptions via a join table. The Order state machine gains a `PENDING_RX_VERIFICATION` status.

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest

**Spec:** `docs/superpowers/specs/2026-05-08-pharmacy-module-design.md`

---

### Task 1: Prisma Schema — New Enums, Models, and Existing Model Changes

**Files:**
- Modify: `apps/api/prisma/schema.prisma`

This task adds all database-level changes. No tests yet — schema is the foundation.

- [ ] **Step 1: Add new enums after the existing `ProductStatus` enum (line ~590)**

Add these two enums right before the `model Product` block:

```prisma
enum PrescriptionStatus {
  PENDING_VERIFICATION
  VERIFIED
  REJECTED
}

enum ControlledSubstanceSchedule {
  NONE
  SCHEDULE_II
  SCHEDULE_III
  SCHEDULE_IV
  SCHEDULE_V
}
```

- [ ] **Step 2: Add `prescriptionRequired` and `controlledSubstanceSchedule` fields to the `Product` model (after `maxQtyPerOrder` field, line ~611)**

```prisma
  prescriptionRequired          Boolean                      @default(false)
  controlledSubstanceSchedule   ControlledSubstanceSchedule  @default(NONE)
```

- [ ] **Step 3: Add `PENDING_RX_VERIFICATION` to the `OrderStatus` enum (line ~814)**

Add it between `PENDING` and `ACCEPTED`:

```prisma
enum OrderStatus {
  PENDING
  PENDING_RX_VERIFICATION
  ACCEPTED
  PREPARING
  READY
  PICKED_UP
  ON_THE_WAY
  DELIVERED
  CANCELLED
  REFUNDED
}
```

- [ ] **Step 4: Add `prescriptions` relation to the `Order` model (after the `review` relation, line ~873)**

```prisma
  prescriptions   OrderPrescription[]
```

- [ ] **Step 5: Add prescription relations to the `User` model (after `campaigns` relation, line ~205)**

```prisma
  prescriptions          Prescription[]  @relation("CustomerPrescriptions")
  verifiedPrescriptions  Prescription[]  @relation("PrescriptionVerifier")
```

- [ ] **Step 6: Add `prescriptions` relation to the `Vendor` model (after `tickets` relation, line ~453)**

```prisma
  prescriptions   Prescription[]
```

- [ ] **Step 7: Add the three new models at the end of the schema file (after the `Campaign` model, line ~1595)**

```prisma
// ─── Pharmacy ───

model Prescription {
  id              String               @id @default(cuid())
  tenantId        String
  customerId      String
  vendorId        String
  status          PrescriptionStatus   @default(PENDING_VERIFICATION)
  doctorName      String?
  patientName     String
  notes           String?
  rejectionReason String?
  rejectionCount  Int                  @default(0)
  verifiedAt      DateTime?
  verifiedBy      String?
  createdAt       DateTime             @default(now())
  updatedAt       DateTime             @updatedAt

  customer        User                 @relation("CustomerPrescriptions", fields: [customerId], references: [id], onDelete: Restrict)
  verifier        User?                @relation("PrescriptionVerifier", fields: [verifiedBy], references: [id], onDelete: SetNull)
  vendor          Vendor               @relation(fields: [vendorId], references: [id], onDelete: Restrict)
  images          PrescriptionImage[]
  orderLinks      OrderPrescription[]

  @@index([tenantId, customerId])
  @@index([tenantId, vendorId, status])
  @@map("prescriptions")
}

model PrescriptionImage {
  id              String       @id @default(cuid())
  prescriptionId  String
  url             String
  sortOrder       Int          @default(0)
  createdAt       DateTime     @default(now())

  prescription    Prescription @relation(fields: [prescriptionId], references: [id], onDelete: Cascade)

  @@index([prescriptionId])
  @@map("prescription_images")
}

model OrderPrescription {
  id              String       @id @default(cuid())
  orderId         String
  prescriptionId  String

  order           Order        @relation(fields: [orderId], references: [id], onDelete: Cascade)
  prescription    Prescription @relation(fields: [prescriptionId], references: [id], onDelete: Restrict)

  @@unique([orderId, prescriptionId])
  @@map("order_prescriptions")
}
```

- [ ] **Step 8: Push schema to database and regenerate Prisma client**

Run: `cd apps/api && npx prisma db push && npx prisma generate`

Expected: Schema pushed successfully, Prisma client regenerated with new types.

- [ ] **Step 9: Commit**

```bash
git add apps/api/prisma/schema.prisma
git commit -m "feat(pharmacy): add Prescription, PrescriptionImage, OrderPrescription schema models

Add PrescriptionStatus and ControlledSubstanceSchedule enums.
Add prescriptionRequired and controlledSubstanceSchedule to Product.
Add PENDING_RX_VERIFICATION to OrderStatus.
Add relations on User, Vendor, and Order models."
```

---

### Task 2: DTOs — Prescription and Pharmacy Order DTOs

**Files:**
- Create: `apps/api/src/modules/pharmacy/dto/prescription.dto.ts`
- Create: `apps/api/src/modules/pharmacy/dto/pharmacy-order.dto.ts`

- [ ] **Step 1: Create prescription DTOs**

Create `apps/api/src/modules/pharmacy/dto/prescription.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsArray,
  MaxLength,
  MinLength,
  Min,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PrescriptionStatus } from '@prisma/client';

export class PrescriptionImageDto {
  @ApiProperty({ example: 'https://storage.example.com/rx/image1.jpg' })
  @IsString()
  url!: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  sortOrder?: number;
}

export class CreatePrescriptionDto {
  @ApiProperty()
  @IsString()
  vendorId!: string;

  @ApiProperty({ example: 'Ahmed Mohamed' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  patientName!: string;

  @ApiPropertyOptional({ example: 'Dr. Youssef Ali' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  doctorName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiProperty({ type: [PrescriptionImageDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionImageDto)
  images!: PrescriptionImageDto[];
}

export class ResubmitPrescriptionDto {
  @ApiPropertyOptional({ type: [PrescriptionImageDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionImageDto)
  images?: PrescriptionImageDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class RejectPrescriptionDto {
  @ApiProperty({ example: 'Prescription image is blurry and unreadable' })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason!: string;
}

export class PrescriptionListQueryDto {
  @ApiPropertyOptional({ enum: PrescriptionStatus })
  @IsOptional()
  @IsEnum(PrescriptionStatus)
  status?: PrescriptionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendorId?: string;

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

export class PrescriptionImageResponseDto {
  id!: string;
  url!: string;
  sortOrder!: number;
}

export class PrescriptionResponseDto {
  id!: string;
  tenantId!: string;
  customerId!: string;
  vendorId!: string;
  status!: string;
  doctorName!: string | null;
  patientName!: string;
  notes!: string | null;
  rejectionReason!: string | null;
  rejectionCount!: number;
  verifiedAt!: string | null;
  verifiedBy!: string | null;
  images!: PrescriptionImageResponseDto[];
  createdAt!: string;
  updatedAt!: string;
}
```

- [ ] **Step 2: Create pharmacy order DTOs**

Create `apps/api/src/modules/pharmacy/dto/pharmacy-order.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, MaxLength, IsDateString, IsNumber, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class RejectOrderRxDto {
  @ApiProperty({ example: 'Prescription does not match ordered products' })
  @IsString()
  @MaxLength(1000)
  reason!: string;
}

export class PendingRxOrderQueryDto {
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

export class ControlledReportQueryDto {
  @ApiPropertyOptional({ description: 'ISO date string — start of range' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'ISO date string — end of range' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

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

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/modules/pharmacy/dto/
git commit -m "feat(pharmacy): add prescription and pharmacy-order DTOs"
```

---

### Task 3: PrescriptionsService — CRUD + Verification Workflow

**Files:**
- Create: `apps/api/src/modules/pharmacy/services/prescriptions.service.ts`

- [ ] **Step 1: Create the prescriptions service**

Create `apps/api/src/modules/pharmacy/services/prescriptions.service.ts`:

```typescript
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type { Prisma, Prescription, PrescriptionImage } from '@prisma/client';
import { PrescriptionStatus } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  CreatePrescriptionDto,
  ResubmitPrescriptionDto,
  RejectPrescriptionDto,
  PrescriptionListQueryDto,
  PrescriptionResponseDto,
  PrescriptionImageResponseDto,
} from '../dto/prescription.dto';

const PRESCRIPTION_INCLUDE = {
  images: { orderBy: { sortOrder: 'asc' as const } },
} satisfies Prisma.PrescriptionInclude;

type PrescriptionWithImages = Prescription & { images: PrescriptionImage[] };

@Injectable()
export class PrescriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(customerId: string, dto: CreatePrescriptionDto): Promise<PrescriptionResponseDto> {
    const tenantId = this.requireTenant();

    const vendor = await this.prisma.vendor.findFirst({
      where: { id: dto.vendorId, tenantId, deletedAt: null, type: 'PHARMACY' },
    });
    if (!vendor) throw new NotFoundException(`Pharmacy vendor ${dto.vendorId} not found`);

    const prescription = await this.prisma.prescription.create({
      data: {
        tenantId,
        customerId,
        vendorId: dto.vendorId,
        patientName: dto.patientName,
        doctorName: dto.doctorName,
        notes: dto.notes,
        images: {
          create: dto.images.map((img) => ({
            url: img.url,
            sortOrder: img.sortOrder ?? 0,
          })),
        },
      },
      include: PRESCRIPTION_INCLUDE,
    });

    return this.toDto(prescription);
  }

  async findById(id: string): Promise<PrescriptionResponseDto> {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, tenantId: this.requireTenant() },
      include: PRESCRIPTION_INCLUDE,
    });
    if (!prescription) throw new NotFoundException(`Prescription ${id} not found`);
    return this.toDto(prescription);
  }

  async listByCustomer(
    customerId: string,
    query: PrescriptionListQueryDto,
  ): Promise<{ data: PrescriptionResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.PrescriptionWhereInput = {
      tenantId,
      customerId,
      ...(query.status && { status: query.status }),
      ...(query.vendorId && { vendorId: query.vendorId }),
    };

    const [prescriptions, total] = await Promise.all([
      this.prisma.prescription.findMany({
        where,
        include: PRESCRIPTION_INCLUDE,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.prescription.count({ where }),
    ]);

    return { data: prescriptions.map((p) => this.toDto(p)), total };
  }

  async listByVendor(
    vendorIds: string[],
    query: PrescriptionListQueryDto,
  ): Promise<{ data: PrescriptionResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.PrescriptionWhereInput = {
      tenantId,
      vendorId: { in: vendorIds },
      ...(query.status && { status: query.status }),
    };

    const [prescriptions, total] = await Promise.all([
      this.prisma.prescription.findMany({
        where,
        include: PRESCRIPTION_INCLUDE,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.prescription.count({ where }),
    ]);

    return { data: prescriptions.map((p) => this.toDto(p)), total };
  }

  async verify(id: string, pharmacistId: string): Promise<PrescriptionResponseDto> {
    const tenantId = this.requireTenant();

    const prescription = await this.prisma.prescription.findFirst({
      where: { id, tenantId },
    });
    if (!prescription) throw new NotFoundException(`Prescription ${id} not found`);
    if (prescription.status !== PrescriptionStatus.PENDING_VERIFICATION) {
      throw new BadRequestException(`Prescription is ${prescription.status}, not PENDING_VERIFICATION`);
    }

    const updated = await this.prisma.prescription.update({
      where: { id },
      data: {
        status: PrescriptionStatus.VERIFIED,
        verifiedAt: new Date(),
        verifiedBy: pharmacistId,
      },
      include: PRESCRIPTION_INCLUDE,
    });

    this.prisma.logAudit('Prescription', 'UPDATE', id);
    return this.toDto(updated);
  }

  async reject(
    id: string,
    dto: RejectPrescriptionDto,
  ): Promise<PrescriptionResponseDto> {
    const tenantId = this.requireTenant();

    const prescription = await this.prisma.prescription.findFirst({
      where: { id, tenantId },
    });
    if (!prescription) throw new NotFoundException(`Prescription ${id} not found`);
    if (prescription.status !== PrescriptionStatus.PENDING_VERIFICATION) {
      throw new BadRequestException(`Prescription is ${prescription.status}, not PENDING_VERIFICATION`);
    }

    const updated = await this.prisma.prescription.update({
      where: { id },
      data: {
        status: PrescriptionStatus.REJECTED,
        rejectionReason: dto.reason,
        rejectionCount: { increment: 1 },
      },
      include: PRESCRIPTION_INCLUDE,
    });

    this.prisma.logAudit('Prescription', 'UPDATE', id);
    return this.toDto(updated);
  }

  async resubmit(
    id: string,
    customerId: string,
    dto: ResubmitPrescriptionDto,
  ): Promise<PrescriptionResponseDto> {
    const tenantId = this.requireTenant();

    const prescription = await this.prisma.prescription.findFirst({
      where: { id, tenantId, customerId },
    });
    if (!prescription) throw new NotFoundException(`Prescription ${id} not found`);
    if (prescription.status !== PrescriptionStatus.REJECTED) {
      throw new BadRequestException('Only rejected prescriptions can be resubmitted');
    }
    if (prescription.rejectionCount >= 3) {
      throw new BadRequestException('Maximum resubmission attempts (3) exceeded');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.images && dto.images.length > 0) {
        await tx.prescriptionImage.deleteMany({ where: { prescriptionId: id } });
        await tx.prescriptionImage.createMany({
          data: dto.images.map((img) => ({
            prescriptionId: id,
            url: img.url,
            sortOrder: img.sortOrder ?? 0,
          })),
        });
      }

      return tx.prescription.update({
        where: { id },
        data: {
          status: PrescriptionStatus.PENDING_VERIFICATION,
          rejectionReason: null,
          ...(dto.notes !== undefined && { notes: dto.notes }),
        },
        include: PRESCRIPTION_INCLUDE,
      });
    });

    return this.toDto(updated);
  }

  async validateForOrder(prescriptionId: string, tenantId: string): Promise<void> {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id: prescriptionId, tenantId, status: PrescriptionStatus.VERIFIED },
    });
    if (!prescription) {
      throw new BadRequestException('A verified prescription is required for this order');
    }
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(prescription: PrescriptionWithImages): PrescriptionResponseDto {
    return {
      id: prescription.id,
      tenantId: prescription.tenantId,
      customerId: prescription.customerId,
      vendorId: prescription.vendorId,
      status: prescription.status,
      doctorName: prescription.doctorName,
      patientName: prescription.patientName,
      notes: prescription.notes,
      rejectionReason: prescription.rejectionReason,
      rejectionCount: prescription.rejectionCount,
      verifiedAt: prescription.verifiedAt?.toISOString() ?? null,
      verifiedBy: prescription.verifiedBy,
      images: prescription.images.map((img): PrescriptionImageResponseDto => ({
        id: img.id,
        url: img.url,
        sortOrder: img.sortOrder,
      })),
      createdAt: prescription.createdAt.toISOString(),
      updatedAt: prescription.updatedAt.toISOString(),
    };
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/modules/pharmacy/services/prescriptions.service.ts
git commit -m "feat(pharmacy): add PrescriptionsService with CRUD and verification workflow"
```

---

### Task 4: PharmacyOrdersService — Order Rx Approval/Rejection

**Files:**
- Create: `apps/api/src/modules/pharmacy/services/pharmacy-orders.service.ts`

- [ ] **Step 1: Create the pharmacy orders service**

Create `apps/api/src/modules/pharmacy/services/pharmacy-orders.service.ts`:

```typescript
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { OrderStatus } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { RejectOrderRxDto, PendingRxOrderQueryDto } from '../dto/pharmacy-order.dto';

@Injectable()
export class PharmacyOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async listPendingVerification(
    vendorIds: string[],
    query: PendingRxOrderQueryDto,
  ) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.OrderWhereInput = {
      tenantId,
      vendorId: { in: vendorIds },
      status: OrderStatus.PENDING_RX_VERIFICATION,
    };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          items: true,
          prescriptions: {
            include: {
              prescription: {
                include: { images: { orderBy: { sortOrder: 'asc' } } },
              },
            },
          },
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return { data: orders, total };
  }

  async approveOrderRx(orderId: string, pharmacistId: string) {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId, status: OrderStatus.PENDING_RX_VERIFICATION },
      include: {
        items: { include: { product: { select: { controlledSubstanceSchedule: true } } } },
      },
    });
    if (!order) throw new NotFoundException(`Order ${orderId} not found or not pending Rx verification`);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.ACCEPTED, acceptedAt: new Date() },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: OrderStatus.PENDING_RX_VERIFICATION,
          toStatus: OrderStatus.ACCEPTED,
          changedBy: pharmacistId,
          note: 'Prescription verified by pharmacist',
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      });
    });

    const hasControlled = order.items.some(
      (item) => item.product.controlledSubstanceSchedule !== 'NONE',
    );
    if (hasControlled) {
      this.prisma.logAudit('Order', 'UPDATE', orderId);
    }

    return updated;
  }

  async rejectOrderRx(orderId: string, pharmacistId: string, dto: RejectOrderRxDto) {
    const tenantId = this.requireTenant();

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId, status: OrderStatus.PENDING_RX_VERIFICATION },
      include: {
        items: { include: { product: { select: { controlledSubstanceSchedule: true } } } },
      },
    });
    if (!order) throw new NotFoundException(`Order ${orderId} not found or not pending Rx verification`);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelledBy: pharmacistId,
          cancelReason: dto.reason,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: OrderStatus.PENDING_RX_VERIFICATION,
          toStatus: OrderStatus.CANCELLED,
          changedBy: pharmacistId,
          note: `Rx rejected: ${dto.reason}`,
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      });
    });

    const hasControlled = order.items.some(
      (item) => item.product.controlledSubstanceSchedule !== 'NONE',
    );
    if (hasControlled) {
      this.prisma.logAudit('Order', 'UPDATE', orderId);
    }

    return updated;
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
git add apps/api/src/modules/pharmacy/services/pharmacy-orders.service.ts
git commit -m "feat(pharmacy): add PharmacyOrdersService with Rx approval and rejection"
```

---

### Task 5: PharmacyAdminService — Admin Views + Controlled Report

**Files:**
- Create: `apps/api/src/modules/pharmacy/services/pharmacy-admin.service.ts`

- [ ] **Step 1: Create the pharmacy admin service**

Create `apps/api/src/modules/pharmacy/services/pharmacy-admin.service.ts`:

```typescript
import { Injectable, ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { PrescriptionListQueryDto, PrescriptionResponseDto } from '../dto/prescription.dto';
import { ControlledReportQueryDto } from '../dto/pharmacy-order.dto';

@Injectable()
export class PharmacyAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async listAllPrescriptions(
    query: PrescriptionListQueryDto,
  ): Promise<{ data: PrescriptionResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.PrescriptionWhereInput = {
      tenantId,
      ...(query.status && { status: query.status }),
      ...(query.vendorId && { vendorId: query.vendorId }),
    };

    const [prescriptions, total] = await Promise.all([
      this.prisma.prescription.findMany({
        where,
        include: { images: { orderBy: { sortOrder: 'asc' } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.prescription.count({ where }),
    ]);

    return {
      data: prescriptions.map((p) => ({
        id: p.id,
        tenantId: p.tenantId,
        customerId: p.customerId,
        vendorId: p.vendorId,
        status: p.status,
        doctorName: p.doctorName,
        patientName: p.patientName,
        notes: p.notes,
        rejectionReason: p.rejectionReason,
        rejectionCount: p.rejectionCount,
        verifiedAt: p.verifiedAt?.toISOString() ?? null,
        verifiedBy: p.verifiedBy,
        images: p.images.map((img) => ({
          id: img.id,
          url: img.url,
          sortOrder: img.sortOrder,
        })),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
      total,
    };
  }

  async controlledSubstanceReport(query: ControlledReportQueryDto) {
    const tenantId = this.requireTenant();

    const dateFilter: Prisma.OrderWhereInput = {};
    if (query.startDate || query.endDate) {
      dateFilter.createdAt = {
        ...(query.startDate && { gte: new Date(query.startDate) }),
        ...(query.endDate && { lte: new Date(query.endDate) }),
      };
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.OrderWhereInput = {
      tenantId,
      ...dateFilter,
      items: {
        some: {
          product: { controlledSubstanceSchedule: { not: 'NONE' } },
        },
      },
    };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          items: {
            where: { product: { controlledSubstanceSchedule: { not: 'NONE' } } },
            include: {
              product: {
                select: {
                  id: true,
                  nameEn: true,
                  nameAr: true,
                  controlledSubstanceSchedule: true,
                },
              },
            },
          },
          prescriptions: {
            include: {
              prescription: {
                select: {
                  id: true,
                  status: true,
                  verifiedBy: true,
                  verifiedAt: true,
                  patientName: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data: orders.map((order) => ({
        orderId: order.id,
        orderNumber: order.orderNumber,
        vendorId: order.vendorId,
        status: order.status,
        createdAt: order.createdAt.toISOString(),
        controlledItems: order.items.map((item) => ({
          productId: item.product.id,
          nameEn: item.product.nameEn,
          nameAr: item.product.nameAr,
          schedule: item.product.controlledSubstanceSchedule,
          quantity: item.quantity,
        })),
        prescriptions: order.prescriptions.map((op) => ({
          prescriptionId: op.prescription.id,
          status: op.prescription.status,
          patientName: op.prescription.patientName,
          verifiedBy: op.prescription.verifiedBy,
          verifiedAt: op.prescription.verifiedAt?.toISOString() ?? null,
        })),
      })),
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

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/modules/pharmacy/services/pharmacy-admin.service.ts
git commit -m "feat(pharmacy): add PharmacyAdminService with prescription list and controlled report"
```

---

### Task 6: PharmacyController + PharmacyModule + AppModule Wiring

**Files:**
- Create: `apps/api/src/modules/pharmacy/pharmacy.controller.ts`
- Create: `apps/api/src/modules/pharmacy/pharmacy.module.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create the pharmacy controller**

Create `apps/api/src/modules/pharmacy/pharmacy.controller.ts`:

```typescript
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { PrescriptionsService } from './services/prescriptions.service';
import { PharmacyOrdersService } from './services/pharmacy-orders.service';
import { PharmacyAdminService } from './services/pharmacy-admin.service';
import {
  CreatePrescriptionDto,
  ResubmitPrescriptionDto,
  RejectPrescriptionDto,
  PrescriptionListQueryDto,
} from './dto/prescription.dto';
import {
  RejectOrderRxDto,
  PendingRxOrderQueryDto,
  ControlledReportQueryDto,
} from './dto/pharmacy-order.dto';

@ApiTags('pharmacy')
@ApiBearerAuth()
@Controller('pharmacy')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PharmacyController {
  constructor(
    private readonly prescriptions: PrescriptionsService,
    private readonly pharmacyOrders: PharmacyOrdersService,
    private readonly pharmacyAdmin: PharmacyAdminService,
    private readonly prisma: PrismaService,
  ) {}

  // ─── Prescription Management ───

  @Post('prescriptions')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Upload a new prescription' })
  async createPrescription(
    @CurrentUser() user: { id: string },
    @Body() dto: CreatePrescriptionDto,
  ) {
    return { data: await this.prescriptions.create(user.id, dto) };
  }

  @Get('prescriptions')
  @Roles(UserRole.CUSTOMER, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'List prescriptions (customer: own, pharmacist: vendor-scoped)' })
  async listPrescriptions(
    @CurrentUser() user: { id: string; role: string },
    @Query() query: PrescriptionListQueryDto,
  ) {
    if (user.role === UserRole.CUSTOMER) {
      const result = await this.prescriptions.listByCustomer(user.id, query);
      return { data: result.data, meta: { total: result.total } };
    }

    const vendors = await this.prisma.vendor.findMany({
      where: { ownerId: user.id, deletedAt: null },
      select: { id: true },
    });
    const result = await this.prescriptions.listByVendor(
      vendors.map((v) => v.id),
      query,
    );
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('prescriptions/:id')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
    UserRole.TENANT_ADMIN,
  )
  @ApiOperation({ summary: 'Get prescription details' })
  async getPrescription(@Param('id') id: string) {
    return { data: await this.prescriptions.findById(id) };
  }

  @Patch('prescriptions/:id/resubmit')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Resubmit a rejected prescription (max 3 rejections)' })
  async resubmitPrescription(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: ResubmitPrescriptionDto,
  ) {
    return { data: await this.prescriptions.resubmit(id, user.id, dto) };
  }

  @Post('prescriptions/:id/verify')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Verify a prescription' })
  async verifyPrescription(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    return { data: await this.prescriptions.verify(id, user.id) };
  }

  @Post('prescriptions/:id/reject')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Reject a prescription (with reason)' })
  async rejectPrescription(
    @Param('id') id: string,
    @Body() dto: RejectPrescriptionDto,
  ) {
    return { data: await this.prescriptions.reject(id, dto) };
  }

  // ─── Order Rx Verification ───

  @Get('orders/pending-verification')
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'List orders awaiting Rx verification' })
  async listPendingRxOrders(
    @CurrentUser() user: { id: string },
    @Query() query: PendingRxOrderQueryDto,
  ) {
    const vendors = await this.prisma.vendor.findMany({
      where: { ownerId: user.id, deletedAt: null },
      select: { id: true },
    });
    const result = await this.pharmacyOrders.listPendingVerification(
      vendors.map((v) => v.id),
      query,
    );
    return { data: result.data, meta: { total: result.total } };
  }

  @Post('orders/:id/approve-rx')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Approve order after Rx review' })
  async approveOrderRx(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    return { data: await this.pharmacyOrders.approveOrderRx(id, user.id) };
  }

  @Post('orders/:id/reject-rx')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Reject order Rx (order gets cancelled)' })
  async rejectOrderRx(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: RejectOrderRxDto,
  ) {
    return { data: await this.pharmacyOrders.rejectOrderRx(id, user.id, dto) };
  }

  // ─── Admin ───

  @Get('admin/prescriptions')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List all prescriptions (admin)' })
  async adminListPrescriptions(@Query() query: PrescriptionListQueryDto) {
    const result = await this.pharmacyAdmin.listAllPrescriptions(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('admin/controlled-report')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Controlled substance report' })
  async controlledReport(@Query() query: ControlledReportQueryDto) {
    const result = await this.pharmacyAdmin.controlledSubstanceReport(query);
    return { data: result.data, meta: { total: result.total } };
  }
}
```

- [ ] **Step 2: Create the pharmacy module**

Create `apps/api/src/modules/pharmacy/pharmacy.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { PharmacyController } from './pharmacy.controller';
import { PrescriptionsService } from './services/prescriptions.service';
import { PharmacyOrdersService } from './services/pharmacy-orders.service';
import { PharmacyAdminService } from './services/pharmacy-admin.service';

@Module({
  controllers: [PharmacyController],
  providers: [PrescriptionsService, PharmacyOrdersService, PharmacyAdminService],
  exports: [PrescriptionsService],
})
export class PharmacyModule {}
```

- [ ] **Step 3: Register PharmacyModule in AppModule**

In `apps/api/src/app.module.ts`, add the import at the top:

```typescript
import { PharmacyModule } from './modules/pharmacy/pharmacy.module';
```

Add `PharmacyModule` to the imports array after `CampaignsModule`:

```typescript
    CampaignsModule,
    PharmacyModule,
```

- [ ] **Step 4: Verify the app compiles**

Run: `cd apps/api && npx tsc --noEmit`

Expected: No compilation errors.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/pharmacy/pharmacy.controller.ts apps/api/src/modules/pharmacy/pharmacy.module.ts apps/api/src/app.module.ts
git commit -m "feat(pharmacy): add PharmacyController, PharmacyModule, and wire into AppModule"
```

---

### Task 7: Orders Integration — Prescription Check on Order Creation

**Files:**
- Modify: `apps/api/src/modules/orders/orders.module.ts`
- Modify: `apps/api/src/modules/orders/orders.service.ts`
- Modify: `apps/api/src/modules/orders/dto/order.dto.ts`

- [ ] **Step 1: Add optional `prescriptionId` to `CreateOrderDto`**

In `apps/api/src/modules/orders/dto/order.dto.ts`, add to `CreateOrderDto` after the `scheduledAt` field:

```typescript
  @ApiPropertyOptional({ description: 'Prescription ID for pharmacy orders' })
  @IsOptional()
  @IsString()
  prescriptionId?: string;
```

- [ ] **Step 2: Import PharmacyModule in OrdersModule**

Replace `apps/api/src/modules/orders/orders.module.ts` with:

```typescript
import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { PharmacyModule } from '../pharmacy/pharmacy.module';

@Module({
  imports: [PharmacyModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
```

- [ ] **Step 3: Modify `OrdersService.createFromCart()` to check prescription-required products**

In `apps/api/src/modules/orders/orders.service.ts`:

Add import at the top:

```typescript
import { PrescriptionsService } from '../pharmacy/services/prescriptions.service';
```

Add `PrescriptionsService` to the constructor:

```typescript
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
    private readonly prescriptionsService: PrescriptionsService,
  ) {}
```

In the `createFromCart` method, after the cart lookup and empty check (after line 67 `if (cart.items.length === 0)`), add the prescription validation. The cart items query needs to include the product's `prescriptionRequired` and `controlledSubstanceSchedule` fields. Modify the cart query `include` to:

```typescript
      include: {
        items: {
          include: {
            product: {
              select: {
                nameEn: true,
                nameAr: true,
                prescriptionRequired: true,
                controlledSubstanceSchedule: true,
              },
            },
          },
        },
        vendor: { select: { id: true } },
        branch: { select: { id: true, deliveryZoneId: true } },
      },
```

After the empty-cart check, add:

```typescript
    const needsRx = cart.items.some(
      (item) =>
        item.product.prescriptionRequired ||
        item.product.controlledSubstanceSchedule !== 'NONE',
    );

    if (needsRx) {
      if (!dto.prescriptionId) {
        throw new BadRequestException(
          'A prescription ID is required for orders containing prescription-required products',
        );
      }
      await this.prescriptionsService.validateForOrder(dto.prescriptionId, tenantId);
    }
```

Change the order status from `OrderStatus.PENDING` to conditionally use `PENDING_RX_VERIFICATION`:

```typescript
          status: needsRx ? OrderStatus.PENDING_RX_VERIFICATION : OrderStatus.PENDING,
```

Update the initial status history to match:

```typescript
      await tx.orderStatusHistory.create({
        data: {
          orderId: created.id,
          fromStatus: null,
          toStatus: needsRx ? OrderStatus.PENDING_RX_VERIFICATION : OrderStatus.PENDING,
          changedBy: userId,
        },
      });
```

After the status history creation and before the cart delete, add the `OrderPrescription` join record creation if needed:

```typescript
      if (needsRx && dto.prescriptionId) {
        await tx.orderPrescription.create({
          data: { orderId: created.id, prescriptionId: dto.prescriptionId },
        });
      }
```

- [ ] **Step 4: Update `VALID_TRANSITIONS` to include `PENDING_RX_VERIFICATION`**

In the `VALID_TRANSITIONS` map at the top of `orders.service.ts`, add the new status:

```typescript
const VALID_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['ACCEPTED', 'CANCELLED'],
  PENDING_RX_VERIFICATION: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['PICKED_UP'],
  PICKED_UP: ['ON_THE_WAY'],
  ON_THE_WAY: ['DELIVERED'],
  DELIVERED: ['REFUNDED'],
};
```

- [ ] **Step 5: Update `cancelOrder` to also allow cancelling `PENDING_RX_VERIFICATION` orders**

In the `cancelOrder` method, update the status check:

```typescript
    if (
      order.status !== 'PENDING' &&
      order.status !== 'PENDING_RX_VERIFICATION' &&
      order.status !== 'ACCEPTED'
    ) {
      throw new BadRequestException(
        `Cannot cancel order in ${order.status} status`,
      );
    }
```

- [ ] **Step 6: Verify compilation**

Run: `cd apps/api && npx tsc --noEmit`

Expected: No compilation errors.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/modules/orders/
git commit -m "feat(pharmacy): integrate prescription validation into order creation

Orders with prescription-required products now require a verified
prescriptionId. These orders start as PENDING_RX_VERIFICATION."
```

---

### Task 8: E2E Tests — Prescription Lifecycle

**Files:**
- Create: `apps/api/test/pharmacy-prescriptions.e2e-spec.ts`

- [ ] **Step 1: Create the prescription lifecycle test file**

Create `apps/api/test/pharmacy-prescriptions.e2e-spec.ts`:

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

describe('Pharmacy Prescriptions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let vendorOwnerToken: string;
  let pharmacyVendorId: string;
  let prescriptionId: string;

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

    // 1. Create tenant
    slug = `pharm-rx-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Pharmacy Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create pharmacy vendor
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'City Pharmacy', nameAr: 'صيدلية المدينة', type: 'PHARMACY' })
      .expect(201);

    pharmacyVendorId = vendorRes.body.data.id;

    // 3. Create CUSTOMER via OTP
    const custPhone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: custPhone, countryCode: 'EG' })
      .expect(202);

    const custCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const custVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code: custCode })
      .expect(200);

    customerToken = custVerifyRes.body.data.accessToken;

    // 4. Create VENDOR_OWNER via OTP + role update
    const ownerPhone = `+2011${Date.now().toString().slice(-8)}`;
    const ownerOtpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ phone: ownerPhone, countryCode: 'EG' })
      .expect(202);

    const ownerCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const ownerVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ challengeId: ownerOtpRes.body.data.challengeId, code: ownerCode })
      .expect(200);

    const ownerId = ownerVerifyRes.body.data.user.id;
    vendorOwnerToken = ownerVerifyRes.body.data.accessToken;

    // Promote to VENDOR_OWNER and assign vendor
    await prisma.user.update({
      where: { id: ownerId },
      data: { role: 'VENDOR_OWNER' },
    });
    await prisma.vendor.update({
      where: { id: pharmacyVendorId },
      data: { ownerId },
    });

    // Re-login to get token with updated role
    const reOtpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ phone: ownerPhone, countryCode: 'EG' })
      .expect(202);
    const reCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const reVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ challengeId: reOtpRes.body.data.challengeId, code: reCode })
      .expect(200);
    vendorOwnerToken = reVerifyRes.body.data.accessToken;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (tenant) {
      await prisma.orderPrescription.deleteMany({ where: { order: { tenantId } } });
      await prisma.prescriptionImage.deleteMany({ where: { prescription: { tenantId } } });
      await prisma.prescription.deleteMany({ where: { tenantId } });
      await prisma.orderStatusHistory.deleteMany({ where: { order: { tenantId } } });
      await prisma.orderItem.deleteMany({ where: { order: { tenantId } } });
      await prisma.order.deleteMany({ where: { tenantId } });
      await prisma.cartItem.deleteMany({ where: { cart: { tenantId } } });
      await prisma.cart.deleteMany({ where: { tenantId } });
      await prisma.productAvailability.deleteMany({ where: { product: { tenantId } } });
      await prisma.modifier.deleteMany({ where: { group: { product: { tenantId } } } });
      await prisma.modifierGroup.deleteMany({ where: { product: { tenantId } } });
      await prisma.productImage.deleteMany({ where: { product: { tenantId } } });
      await prisma.product.deleteMany({ where: { tenantId } });
      await prisma.category.deleteMany({ where: { tenantId } });
      await prisma.vendorBranch.deleteMany({ where: { vendor: { tenantId } } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await app.close();
  });

  // ─── Upload ───

  it('POST /pharmacy/prescriptions — customer uploads prescription → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Ahmed Mohamed',
        doctorName: 'Dr. Youssef',
        notes: 'For blood pressure medication',
        images: [{ url: 'https://storage.example.com/rx/img1.jpg', sortOrder: 0 }],
      })
      .expect(201);

    expect(res.body.data.status).toBe('PENDING_VERIFICATION');
    expect(res.body.data.patientName).toBe('Ahmed Mohamed');
    expect(res.body.data.images).toHaveLength(1);
    prescriptionId = res.body.data.id;
  });

  it('POST /pharmacy/prescriptions — without images → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Ahmed Mohamed',
        images: [],
      })
      .expect(400);
  });

  it('POST /pharmacy/prescriptions — without patientName → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        images: [{ url: 'https://storage.example.com/rx/img1.jpg' }],
      })
      .expect(400);
  });

  it('POST /pharmacy/prescriptions — non-CUSTOMER → 403', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Test',
        images: [{ url: 'https://storage.example.com/rx/img.jpg' }],
      })
      .expect(403);
  });

  // ─── List ───

  it('GET /pharmacy/prescriptions — customer lists own prescriptions', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /pharmacy/prescriptions — pharmacist lists pending for vendor', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /pharmacy/prescriptions/:id — get details', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/pharmacy/prescriptions/${prescriptionId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(prescriptionId);
    expect(res.body.data.images).toHaveLength(1);
  });

  // ─── Verify ───

  it('POST /pharmacy/prescriptions/:id/verify — pharmacist verifies → VERIFIED', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${prescriptionId}/verify`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('VERIFIED');
    expect(res.body.data.verifiedAt).toBeTruthy();
    expect(res.body.data.verifiedBy).toBeTruthy();
  });

  it('POST /pharmacy/prescriptions/:id/verify — non-pharmacist → 403', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${prescriptionId}/verify`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  // ─── Reject + Resubmit ───

  it('Reject → Resubmit → Reject cycle (max 3)', async () => {
    // Create a new prescription for reject testing
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Test Patient',
        images: [{ url: 'https://storage.example.com/rx/reject-test.jpg' }],
      })
      .expect(201);
    const rxId = createRes.body.data.id;

    // Reject 1
    const rejectRes = await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${rxId}/reject`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({ reason: 'Image is blurry' })
      .expect(200);
    expect(rejectRes.body.data.status).toBe('REJECTED');
    expect(rejectRes.body.data.rejectionReason).toBe('Image is blurry');
    expect(rejectRes.body.data.rejectionCount).toBe(1);

    // Resubmit 1
    const resubRes = await request(app.getHttpServer())
      .patch(`/api/v1/pharmacy/prescriptions/${rxId}/resubmit`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        images: [{ url: 'https://storage.example.com/rx/better.jpg' }],
      })
      .expect(200);
    expect(resubRes.body.data.status).toBe('PENDING_VERIFICATION');
    expect(resubRes.body.data.rejectionReason).toBeNull();

    // Reject 2 + Resubmit 2
    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${rxId}/reject`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({ reason: 'Still unreadable' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/pharmacy/prescriptions/${rxId}/resubmit`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        images: [{ url: 'https://storage.example.com/rx/third-try.jpg' }],
      })
      .expect(200);

    // Reject 3 — should reach max
    const reject3Res = await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${rxId}/reject`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({ reason: 'Wrong prescription' })
      .expect(200);
    expect(reject3Res.body.data.rejectionCount).toBe(3);

    // Resubmit after 3 rejections → 400
    await request(app.getHttpServer())
      .patch(`/api/v1/pharmacy/prescriptions/${rxId}/resubmit`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        images: [{ url: 'https://storage.example.com/rx/fourth.jpg' }],
      })
      .expect(400);
  });
});
```

- [ ] **Step 2: Run tests**

Run: `cd apps/api && npx vitest run test/pharmacy-prescriptions.e2e-spec.ts`

Expected: All tests pass.

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/pharmacy-prescriptions.e2e-spec.ts
git commit -m "test(pharmacy): add e2e tests for prescription lifecycle"
```

---

### Task 9: E2E Tests — Order Rx Flow

**Files:**
- Create: `apps/api/test/pharmacy-orders.e2e-spec.ts`

- [ ] **Step 1: Create the order Rx flow test file**

Create `apps/api/test/pharmacy-orders.e2e-spec.ts`:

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

describe('Pharmacy Orders (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let vendorOwnerToken: string;
  let pharmacyVendorId: string;
  let rxProductId: string;
  let normalProductId: string;
  let controlledProductId: string;
  let verifiedRxId: string;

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

    // 1. Create tenant
    slug = `pharm-ord-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Pharmacy Orders Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create pharmacy vendor + category + products
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Test Pharmacy', nameAr: 'صيدلية تست', type: 'PHARMACY' })
      .expect(201);
    pharmacyVendorId = vendorRes.body.data.id;

    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Medications', nameAr: 'أدوية', vendorId: pharmacyVendorId })
      .expect(201);
    const categoryId = catRes.body.data.id;

    // Normal product (no Rx required)
    const normalRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Vitamin C', nameAr: 'فيتامين سي',
        categoryId, vendorId: pharmacyVendorId, basePrice: 25.00,
      })
      .expect(201);
    normalProductId = normalRes.body.data.id;

    // Rx-required product (set via direct DB since we don't have a product update for these fields yet)
    const rxRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Amoxicillin 500mg', nameAr: 'أموكسيسيلين',
        categoryId, vendorId: pharmacyVendorId, basePrice: 45.00,
      })
      .expect(201);
    rxProductId = rxRes.body.data.id;
    await prisma.product.update({
      where: { id: rxProductId },
      data: { prescriptionRequired: true },
    });

    // Controlled substance product
    const ctrlRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Tramadol 50mg', nameAr: 'ترامادول',
        categoryId, vendorId: pharmacyVendorId, basePrice: 80.00,
      })
      .expect(201);
    controlledProductId = ctrlRes.body.data.id;
    await prisma.product.update({
      where: { id: controlledProductId },
      data: {
        prescriptionRequired: true,
        controlledSubstanceSchedule: 'SCHEDULE_IV',
      },
    });

    // 3. Create CUSTOMER via OTP
    const custPhone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: custPhone, countryCode: 'EG' })
      .expect(202);
    const custCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const custVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code: custCode })
      .expect(200);
    customerToken = custVerifyRes.body.data.accessToken;

    // 4. Create VENDOR_OWNER
    const ownerPhone = `+2011${Date.now().toString().slice(-8)}`;
    const ownerOtpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ phone: ownerPhone, countryCode: 'EG' })
      .expect(202);
    const ownerCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const ownerVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ challengeId: ownerOtpRes.body.data.challengeId, code: ownerCode })
      .expect(200);
    const ownerId = ownerVerifyRes.body.data.user.id;
    await prisma.user.update({ where: { id: ownerId }, data: { role: 'VENDOR_OWNER' } });
    await prisma.vendor.update({ where: { id: pharmacyVendorId }, data: { ownerId } });
    // Re-login
    const reOtpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ phone: ownerPhone, countryCode: 'EG' })
      .expect(202);
    const reCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const reVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ challengeId: reOtpRes.body.data.challengeId, code: reCode })
      .expect(200);
    vendorOwnerToken = reVerifyRes.body.data.accessToken;

    // 5. Create and verify a prescription
    const rxCreateRes = await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Order Test Patient',
        images: [{ url: 'https://storage.example.com/rx/order-test.jpg' }],
      })
      .expect(201);
    verifiedRxId = rxCreateRes.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${verifiedRxId}/verify`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (tenant) {
      await prisma.orderPrescription.deleteMany({ where: { order: { tenantId } } });
      await prisma.prescriptionImage.deleteMany({ where: { prescription: { tenantId } } });
      await prisma.prescription.deleteMany({ where: { tenantId } });
      await prisma.orderStatusHistory.deleteMany({ where: { order: { tenantId } } });
      await prisma.orderItem.deleteMany({ where: { order: { tenantId } } });
      await prisma.order.deleteMany({ where: { tenantId } });
      await prisma.cartItem.deleteMany({ where: { cart: { tenantId } } });
      await prisma.cart.deleteMany({ where: { tenantId } });
      await prisma.productAvailability.deleteMany({ where: { product: { tenantId } } });
      await prisma.modifier.deleteMany({ where: { group: { product: { tenantId } } } });
      await prisma.modifierGroup.deleteMany({ where: { product: { tenantId } } });
      await prisma.productImage.deleteMany({ where: { product: { tenantId } } });
      await prisma.product.deleteMany({ where: { tenantId } });
      await prisma.category.deleteMany({ where: { tenantId } });
      await prisma.vendorBranch.deleteMany({ where: { vendor: { tenantId } } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await app.close();
  });

  // Helper: add item to cart and create order
  async function addToCartAndOrder(productId: string, prescriptionId?: string) {
    const cartRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId: pharmacyVendorId, productId, quantity: 1 })
      .expect(201);

    const cartId = cartRes.body.data.id;

    return request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ cartId, ...(prescriptionId && { prescriptionId }) });
  }

  it('Create order with normal product → PENDING (no Rx needed)', async () => {
    const res = await addToCartAndOrder(normalProductId);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('PENDING');
  });

  it('Create order with Rx product without prescription → 400', async () => {
    const res = await addToCartAndOrder(rxProductId);
    expect(res.status).toBe(400);
  });

  it('Create order with Rx product + unverified prescription → 400', async () => {
    const unverifiedRx = await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Unverified Test',
        images: [{ url: 'https://storage.example.com/rx/unverified.jpg' }],
      })
      .expect(201);

    const res = await addToCartAndOrder(rxProductId, unverifiedRx.body.data.id);
    expect(res.status).toBe(400);
  });

  it('Create order with Rx product + verified prescription → PENDING_RX_VERIFICATION', async () => {
    const res = await addToCartAndOrder(rxProductId, verifiedRxId);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('PENDING_RX_VERIFICATION');
  });

  it('Pharmacist approves order Rx → ACCEPTED', async () => {
    const orderRes = await addToCartAndOrder(rxProductId, verifiedRxId);
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id;

    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/orders/${orderId}/approve-rx`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(approveRes.body.data.status).toBe('ACCEPTED');
  });

  it('Pharmacist rejects order Rx → CANCELLED', async () => {
    const orderRes = await addToCartAndOrder(rxProductId, verifiedRxId);
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id;

    const rejectRes = await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/orders/${orderId}/reject-rx`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({ reason: 'Prescription does not match ordered medication' })
      .expect(200);

    expect(rejectRes.body.data.status).toBe('CANCELLED');
  });

  it('Non-pharmacist cannot approve order Rx → 403', async () => {
    const orderRes = await addToCartAndOrder(rxProductId, verifiedRxId);
    expect(orderRes.status).toBe(201);

    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/orders/${orderRes.body.data.id}/approve-rx`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  it('Create order with controlled substance + verified prescription → audit log created', async () => {
    const orderRes = await addToCartAndOrder(controlledProductId, verifiedRxId);
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/orders/${orderId}/approve-rx`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    const auditLogs = await prisma.auditLog.findMany({
      where: { tenantId, entityType: 'Order', entityId: orderId },
    });
    expect(auditLogs.length).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run tests**

Run: `cd apps/api && npx vitest run test/pharmacy-orders.e2e-spec.ts`

Expected: All tests pass.

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/pharmacy-orders.e2e-spec.ts
git commit -m "test(pharmacy): add e2e tests for order Rx verification flow"
```

---

### Task 10: E2E Tests — Admin & Reporting

**Files:**
- Create: `apps/api/test/pharmacy-admin.e2e-spec.ts`

- [ ] **Step 1: Create the admin test file**

Create `apps/api/test/pharmacy-admin.e2e-spec.ts`:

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

describe('Pharmacy Admin (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let vendorOwnerToken: string;
  let pharmacyVendorId: string;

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

    // 1. Create tenant
    slug = `pharm-adm-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Pharmacy Admin Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create pharmacy vendor
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Admin Test Pharmacy', nameAr: 'صيدلية أدمن', type: 'PHARMACY' })
      .expect(201);
    pharmacyVendorId = vendorRes.body.data.id;

    // 3. Create category + controlled product
    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Controlled', nameAr: 'مقيدة', vendorId: pharmacyVendorId })
      .expect(201);
    const categoryId = catRes.body.data.id;

    const ctrlRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Codeine Syrup', nameAr: 'شراب كوديين',
        categoryId, vendorId: pharmacyVendorId, basePrice: 60.00,
      })
      .expect(201);
    await prisma.product.update({
      where: { id: ctrlRes.body.data.id },
      data: { prescriptionRequired: true, controlledSubstanceSchedule: 'SCHEDULE_V' },
    });

    // 4. Customer + vendor owner setup
    const custPhone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: custPhone, countryCode: 'EG' })
      .expect(202);
    const custCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const custVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code: custCode })
      .expect(200);
    customerToken = custVerifyRes.body.data.accessToken;

    const ownerPhone = `+2011${Date.now().toString().slice(-8)}`;
    const ownerOtpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ phone: ownerPhone, countryCode: 'EG' })
      .expect(202);
    const ownerCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const ownerVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ challengeId: ownerOtpRes.body.data.challengeId, code: ownerCode })
      .expect(200);
    const ownerId = ownerVerifyRes.body.data.user.id;
    await prisma.user.update({ where: { id: ownerId }, data: { role: 'VENDOR_OWNER' } });
    await prisma.vendor.update({ where: { id: pharmacyVendorId }, data: { ownerId } });
    const reOtpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ phone: ownerPhone, countryCode: 'EG' })
      .expect(202);
    const reCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const reVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ challengeId: reOtpRes.body.data.challengeId, code: reCode })
      .expect(200);
    vendorOwnerToken = reVerifyRes.body.data.accessToken;

    // 5. Create a prescription and an order with controlled substance
    const rxRes = await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Admin Report Test',
        images: [{ url: 'https://storage.example.com/rx/admin-test.jpg' }],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${rxRes.body.data.id}/verify`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    // Create order with controlled product
    const cartRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId: pharmacyVendorId, productId: ctrlRes.body.data.id, quantity: 1 })
      .expect(201);

    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ cartId: cartRes.body.data.id, prescriptionId: rxRes.body.data.id })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/orders/${orderRes.body.data.id}/approve-rx`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (tenant) {
      await prisma.orderPrescription.deleteMany({ where: { order: { tenantId } } });
      await prisma.prescriptionImage.deleteMany({ where: { prescription: { tenantId } } });
      await prisma.prescription.deleteMany({ where: { tenantId } });
      await prisma.orderStatusHistory.deleteMany({ where: { order: { tenantId } } });
      await prisma.orderItem.deleteMany({ where: { order: { tenantId } } });
      await prisma.order.deleteMany({ where: { tenantId } });
      await prisma.cartItem.deleteMany({ where: { cart: { tenantId } } });
      await prisma.cart.deleteMany({ where: { tenantId } });
      await prisma.productAvailability.deleteMany({ where: { product: { tenantId } } });
      await prisma.modifier.deleteMany({ where: { group: { product: { tenantId } } } });
      await prisma.modifierGroup.deleteMany({ where: { product: { tenantId } } });
      await prisma.productImage.deleteMany({ where: { product: { tenantId } } });
      await prisma.product.deleteMany({ where: { tenantId } });
      await prisma.category.deleteMany({ where: { tenantId } });
      await prisma.vendorBranch.deleteMany({ where: { vendor: { tenantId } } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await app.close();
  });

  it('GET /pharmacy/admin/prescriptions — admin lists all prescriptions', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pharmacy/admin/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /pharmacy/admin/prescriptions — filter by status', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pharmacy/admin/prescriptions?status=VERIFIED')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    for (const rx of res.body.data) {
      expect(rx.status).toBe('VERIFIED');
    }
  });

  it('GET /pharmacy/admin/controlled-report — returns controlled substance orders', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pharmacy/admin/controlled-report')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    const order = res.body.data[0];
    expect(order.controlledItems.length).toBeGreaterThanOrEqual(1);
    expect(order.controlledItems[0].schedule).not.toBe('NONE');
  });

  it('GET /pharmacy/admin/controlled-report — date range filter', async () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    const tomorrow = new Date(Date.now() + 86400000).toISOString();

    const res = await request(app.getHttpServer())
      .get(`/api/v1/pharmacy/admin/controlled-report?startDate=${yesterday}&endDate=${tomorrow}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /pharmacy/admin/prescriptions — non-admin → 403', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/pharmacy/admin/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });
});
```

- [ ] **Step 2: Run tests**

Run: `cd apps/api && npx vitest run test/pharmacy-admin.e2e-spec.ts`

Expected: All tests pass.

- [ ] **Step 3: Run the full test suite to verify no regressions**

Run: `cd apps/api && npx vitest run`

Expected: All existing tests + new pharmacy tests pass (540+ total).

- [ ] **Step 4: Commit**

```bash
git add apps/api/test/pharmacy-admin.e2e-spec.ts
git commit -m "test(pharmacy): add e2e tests for admin prescriptions and controlled substance report"
```

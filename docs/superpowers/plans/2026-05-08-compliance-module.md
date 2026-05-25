# Compliance Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add audit logging (Prisma middleware), GDPR data export/anonymization, and consent/T&C tracking to the Delivary platform.

**Architecture:** A new `ComplianceModule` with 3 services (audit, consent, GDPR) and one controller. Audit logging hooks into `PrismaService` via Prisma `$use` middleware, reading actor identity from the existing CLS context (extended with userId/IP/userAgent). GDPR export collects from all user tables; anonymization replaces PII and deletes ephemeral records in a single transaction.

**Tech Stack:** NestJS 11, Prisma 6, nestjs-cls, Vitest + supertest

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Modify | `apps/api/prisma/schema.prisma` | Add AuditLog, ConsentRecord, DataRequest models + enums + User relations |
| Modify | `apps/api/src/infrastructure/cls/tenant-context.service.ts` | Add userId, ipAddress, userAgent getters/setters |
| Create | `apps/api/src/common/interceptors/audit-context.interceptor.ts` | Populate CLS with userId/IP/userAgent from request |
| Modify | `apps/api/src/common/common.module.ts` | Register AuditContextInterceptor globally |
| Modify | `apps/api/src/infrastructure/prisma/prisma.service.ts` | Register audit middleware in onModuleInit |
| Modify | `apps/api/src/infrastructure/prisma/prisma.module.ts` | Inject TenantContextService into PrismaService |
| Create | `apps/api/src/modules/compliance/dto/audit.dto.ts` | Audit log query DTOs |
| Create | `apps/api/src/modules/compliance/dto/consent.dto.ts` | Consent accept/revoke DTOs |
| Create | `apps/api/src/modules/compliance/dto/data-request.dto.ts` | Data request DTOs |
| Create | `apps/api/src/modules/compliance/audit.service.ts` | Audit log query service |
| Create | `apps/api/src/modules/compliance/consent.service.ts` | Consent CRUD service |
| Create | `apps/api/src/modules/compliance/compliance.service.ts` | GDPR export + anonymization |
| Create | `apps/api/src/modules/compliance/compliance.controller.ts` | All compliance endpoints |
| Create | `apps/api/src/modules/compliance/compliance.module.ts` | Module wiring |
| Modify | `apps/api/src/app.module.ts` | Import ComplianceModule |
| Create | `apps/api/test/compliance-audit.e2e-spec.ts` | Audit log e2e tests |
| Create | `apps/api/test/compliance-consent.e2e-spec.ts` | Consent e2e tests |
| Create | `apps/api/test/compliance-gdpr.e2e-spec.ts` | GDPR export + anonymization e2e tests |

---

### Task 1: Prisma Schema — Add Compliance Models

**Files:**
- Modify: `apps/api/prisma/schema.prisma`

- [ ] **Step 1: Add enums and models to schema.prisma**

Append the following after the Notifications section (line ~1297):

```prisma
// ───────────────────────────── Compliance ─────────────────────────────

enum AuditAction {
  CREATE
  UPDATE
  DELETE
}

model AuditLog {
  id          String      @id @default(cuid())
  tenantId    String?
  entityType  String
  entityId    String
  action      AuditAction
  performedBy String?
  ipAddress   String?
  userAgent   String?
  metadata    Json        @default("{}")
  createdAt   DateTime    @default(now())

  @@index([tenantId, entityType, entityId])
  @@index([tenantId, performedBy])
  @@index([tenantId, createdAt])
  @@map("audit_logs")
}

enum ConsentType {
  TERMS_OF_SERVICE
  PRIVACY_POLICY
  MARKETING_EMAILS
  PUSH_NOTIFICATIONS
  DATA_PROCESSING
}

model ConsentRecord {
  id          String      @id @default(cuid())
  tenantId    String?
  userId      String
  type        ConsentType
  version     String
  acceptedAt  DateTime    @default(now())
  revokedAt   DateTime?
  ipAddress   String?
  userAgent   String?

  user        User        @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, type])
  @@index([tenantId, type])
  @@map("consent_records")
}

enum DataRequestType {
  EXPORT
  DELETION
}

enum DataRequestStatus {
  PENDING
  PROCESSING
  COMPLETED
  FAILED
}

model DataRequest {
  id            String            @id @default(cuid())
  tenantId      String?
  userId        String
  type          DataRequestType
  status        DataRequestStatus @default(PENDING)
  requestedAt   DateTime          @default(now())
  processedAt   DateTime?
  completedAt   DateTime?
  resultUrl     String?
  errorMessage  String?
  processedBy   String?

  user          User              @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([tenantId, userId])
  @@index([tenantId, status])
  @@map("data_requests")
}
```

- [ ] **Step 2: Add relations to User model**

In the `User` model (around line 198), add these two lines after `notifications Notification[]`:

```prisma
  consentRecords ConsentRecord[]
  dataRequests   DataRequest[]
```

- [ ] **Step 3: Generate Prisma client and run migration**

Run:
```bash
cd apps/api && npx prisma migrate dev --name add_compliance_models
```
Expected: Migration created and applied, Prisma client regenerated.

- [ ] **Step 4: Verify Prisma client types**

Run:
```bash
cd apps/api && npx prisma generate
```
Expected: No errors. `AuditLog`, `ConsentRecord`, `DataRequest`, `AuditAction`, `ConsentType`, `DataRequestType`, `DataRequestStatus` are now importable from `@prisma/client`.

- [ ] **Step 5: Commit**

```bash
git add apps/api/prisma/
git commit -m "feat(compliance): add AuditLog, ConsentRecord, DataRequest schema models"
```

---

### Task 2: Extend CLS Context with Actor Identity

**Files:**
- Modify: `apps/api/src/infrastructure/cls/tenant-context.service.ts`
- Create: `apps/api/src/common/interceptors/audit-context.interceptor.ts`
- Modify: `apps/api/src/common/common.module.ts`

- [ ] **Step 1: Add userId, ipAddress, userAgent to TenantContextService**

Replace the full file content of `apps/api/src/infrastructure/cls/tenant-context.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';

export interface TenantContextSnapshot {
  id: string;
  slug: string;
}

@Injectable()
export class TenantContextService {
  constructor(private readonly cls: ClsService) {}

  getTenantId(): string | null {
    return this.cls.get('tenantId') ?? null;
  }

  getTenant(): TenantContextSnapshot | null {
    return this.cls.get('tenant') ?? null;
  }

  getUserId(): string | null {
    return this.cls.get('userId') ?? null;
  }

  setUserId(userId: string): void {
    this.cls.set('userId', userId);
  }

  getIpAddress(): string | null {
    return this.cls.get('ipAddress') ?? null;
  }

  setIpAddress(ip: string): void {
    this.cls.set('ipAddress', ip);
  }

  getUserAgent(): string | null {
    return this.cls.get('userAgent') ?? null;
  }

  setUserAgent(ua: string): void {
    this.cls.set('userAgent', ua);
  }

  /** For use in tests or platform-super-admin endpoints that bypass tenant context. */
  runWithTenant<T>(tenantId: string, fn: () => T): T {
    return this.cls.run(() => {
      this.cls.set('tenantId', tenantId);
      return fn();
    }) as T;
  }
}
```

- [ ] **Step 2: Create AuditContextInterceptor**

Create `apps/api/src/common/interceptors/audit-context.interceptor.ts`:

```typescript
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';

@Injectable()
export class AuditContextInterceptor implements NestInterceptor {
  constructor(private readonly tenantCtx: TenantContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();

    const user = request.user as { id?: string } | undefined;
    if (user?.id) {
      this.tenantCtx.setUserId(user.id);
    }

    const ip = request.ip ?? request.socket?.remoteAddress ?? null;
    if (ip) {
      this.tenantCtx.setIpAddress(ip);
    }

    const userAgent = request.headers?.['user-agent'] ?? null;
    if (userAgent) {
      this.tenantCtx.setUserAgent(userAgent);
    }

    return next.handle();
  }
}
```

- [ ] **Step 3: Register AuditContextInterceptor globally in CommonModule**

Replace the full content of `apps/api/src/common/common.module.ts`:

```typescript
import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { TransformInterceptor } from './interceptors/transform.interceptor';
import { AuditContextInterceptor } from './interceptors/audit-context.interceptor';

@Global()
@Module({
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditContextInterceptor },
  ],
})
export class CommonModule {}
```

- [ ] **Step 4: Verify the app still compiles**

Run:
```bash
cd apps/api && npx tsc --noEmit
```
Expected: No type errors.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/infrastructure/cls/tenant-context.service.ts apps/api/src/common/interceptors/audit-context.interceptor.ts apps/api/src/common/common.module.ts
git commit -m "feat(compliance): extend CLS context with userId, IP, userAgent"
```

---

### Task 3: Prisma Audit Middleware

**Files:**
- Modify: `apps/api/src/infrastructure/prisma/prisma.service.ts`
- Modify: `apps/api/src/infrastructure/prisma/prisma.module.ts`

- [ ] **Step 1: Add audit middleware to PrismaService**

Replace the full content of `apps/api/src/infrastructure/prisma/prisma.service.ts`:

```typescript
import { Injectable, OnModuleInit, OnModuleDestroy, Logger, Inject, Optional } from '@nestjs/common';
import { PrismaClient, AuditAction } from '@prisma/client';
import { TenantContextService } from '../cls/tenant-context.service';

const AUDIT_ACTION_MAP: Record<string, AuditAction> = {
  create: AuditAction.CREATE,
  update: AuditAction.UPDATE,
  delete: AuditAction.DELETE,
};

const SKIP_MODELS = new Set(['AuditLog']);

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor(
    @Optional() @Inject(TenantContextService)
    private readonly tenantCtx?: TenantContextService,
  ) {
    super();
  }

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Prisma connected to database');
    this.registerAuditMiddleware();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      this.logger.error('Database health check failed', error);
      return false;
    }
  }

  private registerAuditMiddleware(): void {
    this.$use(async (params, next) => {
      const result = await next(params);

      const action = AUDIT_ACTION_MAP[params.action];
      if (!action || !params.model || SKIP_MODELS.has(params.model)) {
        return result;
      }

      try {
        const entityId = this.extractEntityId(params, result);
        if (!entityId) return result;

        const tenantId = this.tenantCtx?.getTenantId() ?? null;
        const performedBy = this.tenantCtx?.getUserId() ?? null;
        const ipAddress = this.tenantCtx?.getIpAddress() ?? null;
        const userAgent = this.tenantCtx?.getUserAgent() ?? null;

        this.auditLog
          .create({
            data: {
              tenantId,
              entityType: params.model,
              entityId,
              action,
              performedBy,
              ipAddress,
              userAgent,
            },
          })
          .catch((err) => {
            this.logger.warn(`Audit log write failed: ${err.message}`);
          });
      } catch {
        // Never block business operations for audit failures
      }

      return result;
    });
  }

  private extractEntityId(
    params: { action: string; args?: Record<string, unknown> },
    result: unknown,
  ): string | null {
    if (params.action === 'create') {
      return (result as { id?: string })?.id ?? null;
    }
    const where = params.args?.where as { id?: string } | undefined;
    return where?.id ?? null;
  }
}
```

- [ ] **Step 2: Update PrismaModule to make TenantContextService available**

The `TenantContextService` is already globally exported from `AppClsModule`, so `PrismaService` can inject it via `@Optional()` without module import changes. No changes needed to `prisma.module.ts`.

Verify by running:
```bash
cd apps/api && npx tsc --noEmit
```
Expected: No type errors.

- [ ] **Step 3: Run existing tests to ensure nothing is broken**

Run:
```bash
cd apps/api && npx vitest run test/notifications.e2e-spec.ts --reporter=verbose
```
Expected: All 8 notification tests pass. The audit middleware runs silently in the background.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/infrastructure/prisma/prisma.service.ts
git commit -m "feat(compliance): add Prisma audit middleware for automatic write logging"
```

---

### Task 4: Compliance DTOs

**Files:**
- Create: `apps/api/src/modules/compliance/dto/audit.dto.ts`
- Create: `apps/api/src/modules/compliance/dto/consent.dto.ts`
- Create: `apps/api/src/modules/compliance/dto/data-request.dto.ts`

- [ ] **Step 1: Create audit DTOs**

Create `apps/api/src/modules/compliance/dto/audit.dto.ts`:

```typescript
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AuditAction } from '@prisma/client';

export class AuditLogQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional({ enum: AuditAction })
  @IsOptional()
  @IsEnum(AuditAction)
  action?: AuditAction;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  performedBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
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
  @Max(100)
  limit?: number;
}
```

- [ ] **Step 2: Create consent DTOs**

Create `apps/api/src/modules/compliance/dto/consent.dto.ts`:

```typescript
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString } from 'class-validator';
import { ConsentType } from '@prisma/client';

export class AcceptConsentDto {
  @ApiProperty({ enum: ConsentType })
  @IsEnum(ConsentType)
  type!: ConsentType;

  @ApiProperty({ example: 'v1.0' })
  @IsString()
  version!: string;
}
```

- [ ] **Step 3: Create data request DTOs**

Create `apps/api/src/modules/compliance/dto/data-request.dto.ts`:

```typescript
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DataRequestStatus, DataRequestType } from '@prisma/client';

export class DataRequestListQueryDto {
  @ApiPropertyOptional({ enum: DataRequestStatus })
  @IsOptional()
  @IsEnum(DataRequestStatus)
  status?: DataRequestStatus;

  @ApiPropertyOptional({ enum: DataRequestType })
  @IsOptional()
  @IsEnum(DataRequestType)
  type?: DataRequestType;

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
```

- [ ] **Step 4: Verify types compile**

Run:
```bash
cd apps/api && npx tsc --noEmit
```
Expected: No type errors.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/compliance/dto/
git commit -m "feat(compliance): add audit, consent, and data-request DTOs"
```

---

### Task 5: Audit Service

**Files:**
- Create: `apps/api/src/modules/compliance/audit.service.ts`

- [ ] **Step 1: Create audit.service.ts**

Create `apps/api/src/modules/compliance/audit.service.ts`:

```typescript
import { Injectable, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { AuditLogQueryDto } from './dto/audit.dto';

@Injectable()
export class AuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async query(query: AuditLogQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.AuditLogWhereInput = { tenantId };
    if (query.entityType) where.entityType = query.entityType;
    if (query.action) where.action = query.action;
    if (query.performedBy) where.performedBy = query.performedBy;
    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt.gte = new Date(query.startDate);
      if (query.endDate) where.createdAt.lte = new Date(query.endDate);
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { data, total };
  }

  async getEntityTrail(entityType: string, entityId: string) {
    const tenantId = this.requireTenant();

    const data = await this.prisma.auditLog.findMany({
      where: { tenantId, entityType, entityId },
      orderBy: { createdAt: 'asc' },
    });

    return { data };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
```

- [ ] **Step 2: Verify compilation**

Run:
```bash
cd apps/api && npx tsc --noEmit
```
Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/modules/compliance/audit.service.ts
git commit -m "feat(compliance): add audit log query service"
```

---

### Task 6: Consent Service

**Files:**
- Create: `apps/api/src/modules/compliance/consent.service.ts`

- [ ] **Step 1: Create consent.service.ts**

Create `apps/api/src/modules/compliance/consent.service.ts`:

```typescript
import {
  Injectable,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ConsentType } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { AcceptConsentDto } from './dto/consent.dto';

@Injectable()
export class ConsentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async accept(userId: string, dto: AcceptConsentDto, ipAddress?: string, userAgent?: string) {
    const tenantId = this.tenantCtx.getTenantId();

    const existing = await this.prisma.consentRecord.findFirst({
      where: {
        userId,
        tenantId,
        type: dto.type,
        version: dto.version,
        revokedAt: null,
      },
    });
    if (existing) {
      throw new ConflictException(
        `Consent ${dto.type} version ${dto.version} already accepted`,
      );
    }

    return this.prisma.consentRecord.create({
      data: {
        tenantId,
        userId,
        type: dto.type,
        version: dto.version,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
      },
    });
  }

  async revoke(userId: string, type: ConsentType) {
    const tenantId = this.tenantCtx.getTenantId();

    const record = await this.prisma.consentRecord.findFirst({
      where: { userId, tenantId, type, revokedAt: null },
    });
    if (!record) {
      throw new NotFoundException(`No active consent of type ${type} found`);
    }

    return this.prisma.consentRecord.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });
  }

  async listByUser(userId: string) {
    const tenantId = this.tenantCtx.getTenantId();

    const data = await this.prisma.consentRecord.findMany({
      where: { userId, tenantId },
      orderBy: { acceptedAt: 'desc' },
    });

    return { data };
  }
}
```

- [ ] **Step 2: Verify compilation**

Run:
```bash
cd apps/api && npx tsc --noEmit
```
Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/modules/compliance/consent.service.ts
git commit -m "feat(compliance): add consent acceptance and revocation service"
```

---

### Task 7: Compliance Service (GDPR Export + Anonymization)

**Files:**
- Create: `apps/api/src/modules/compliance/compliance.service.ts`

- [ ] **Step 1: Create compliance.service.ts**

Create `apps/api/src/modules/compliance/compliance.service.ts`:

```typescript
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DataRequestStatus, DataRequestType, UserStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { DataRequestListQueryDto } from './dto/data-request.dto';

@Injectable()
export class ComplianceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async requestExport(userId: string) {
    const tenantId = this.tenantCtx.getTenantId();

    const existing = await this.prisma.dataRequest.findFirst({
      where: {
        userId,
        tenantId,
        type: DataRequestType.EXPORT,
        status: { in: [DataRequestStatus.PENDING, DataRequestStatus.PROCESSING] },
      },
    });
    if (existing) {
      throw new BadRequestException('An export request is already in progress');
    }

    const dataRequest = await this.prisma.dataRequest.create({
      data: { tenantId, userId, type: DataRequestType.EXPORT },
    });

    const exportData = await this.collectUserData(userId, tenantId);

    await this.prisma.dataRequest.update({
      where: { id: dataRequest.id },
      data: {
        status: DataRequestStatus.COMPLETED,
        processedAt: new Date(),
        completedAt: new Date(),
      },
    });

    return { requestId: dataRequest.id, data: exportData };
  }

  async requestDeletion(userId: string) {
    const tenantId = this.tenantCtx.getTenantId();

    const existing = await this.prisma.dataRequest.findFirst({
      where: {
        userId,
        tenantId,
        type: DataRequestType.DELETION,
        status: { in: [DataRequestStatus.PENDING, DataRequestStatus.PROCESSING] },
      },
    });
    if (existing) {
      throw new BadRequestException('A deletion request is already in progress');
    }

    return this.prisma.dataRequest.create({
      data: { tenantId, userId, type: DataRequestType.DELETION },
    });
  }

  async listMyRequests(userId: string) {
    const tenantId = this.tenantCtx.getTenantId();

    const data = await this.prisma.dataRequest.findMany({
      where: { userId, tenantId },
      orderBy: { requestedAt: 'desc' },
    });

    return { data };
  }

  async listAllRequests(query: DataRequestListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.DataRequestWhereInput = { tenantId };
    if (query.status) where.status = query.status;
    if (query.type) where.type = query.type;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.dataRequest.findMany({
        where,
        orderBy: { requestedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.dataRequest.count({ where }),
    ]);

    return { data, total };
  }

  async processRequest(requestId: string, adminId: string) {
    const tenantId = this.requireTenant();

    const dataRequest = await this.prisma.dataRequest.findFirst({
      where: { id: requestId, tenantId },
    });
    if (!dataRequest) throw new NotFoundException('Data request not found');
    if (dataRequest.status !== DataRequestStatus.PENDING) {
      throw new BadRequestException(`Request is already ${dataRequest.status}`);
    }

    await this.prisma.dataRequest.update({
      where: { id: requestId },
      data: {
        status: DataRequestStatus.PROCESSING,
        processedAt: new Date(),
        processedBy: adminId,
      },
    });

    try {
      if (dataRequest.type === DataRequestType.EXPORT) {
        const exportData = await this.collectUserData(dataRequest.userId, tenantId);
        await this.prisma.dataRequest.update({
          where: { id: requestId },
          data: {
            status: DataRequestStatus.COMPLETED,
            completedAt: new Date(),
          },
        });
        return { requestId, data: exportData };
      }

      await this.anonymizeUser(dataRequest.userId);
      await this.prisma.dataRequest.update({
        where: { id: requestId },
        data: {
          status: DataRequestStatus.COMPLETED,
          completedAt: new Date(),
        },
      });
      return { requestId, status: 'completed' };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      await this.prisma.dataRequest.update({
        where: { id: requestId },
        data: {
          status: DataRequestStatus.FAILED,
          errorMessage: message,
        },
      });
      throw err;
    }
  }

  private async collectUserData(userId: string, tenantId: string | null) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        locale: true,
        countryCode: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const [addresses, orders, reviews, payments, walletTransactions, favorites, notifications, consentRecords, driverProfile] =
      await Promise.all([
        this.prisma.customerAddress.findMany({ where: { userId, tenantId: tenantId ?? undefined } }),
        this.prisma.order.findMany({
          where: { userId, tenantId: tenantId ?? undefined },
          include: { items: true },
        }),
        this.prisma.review.findMany({ where: { userId, tenantId: tenantId ?? undefined } }),
        this.prisma.paymentTransaction.findMany({
          where: { userId, tenantId: tenantId ?? undefined },
          select: {
            id: true,
            gateway: true,
            method: true,
            status: true,
            amount: true,
            currency: true,
            createdAt: true,
          },
        }),
        this.prisma.walletAccount.findMany({
          where: { userId, tenantId: tenantId ?? undefined },
          include: { transactions: true },
        }),
        this.prisma.customerFavorite.findMany({ where: { userId, tenantId: tenantId ?? undefined } }),
        this.prisma.notification.findMany({ where: { userId, tenantId: tenantId ?? undefined } }),
        this.prisma.consentRecord.findMany({ where: { userId, tenantId } }),
        this.prisma.driverProfile.findUnique({
          where: { userId },
          include: { vehicles: true, shifts: true },
        }),
      ]);

    return {
      user,
      addresses,
      orders,
      reviews,
      payments,
      walletTransactions,
      favorites,
      notifications,
      consentRecords,
      driverProfile,
    };
  }

  private async anonymizeUser(userId: string) {
    const cuid = `del_${Date.now()}`;

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          fullName: '[DELETED]',
          email: `deleted_${cuid}@anon.local`,
          phone: null,
          passwordHash: null,
          status: UserStatus.DELETED,
          deletedAt: new Date(),
        },
      });

      await tx.customerAddress.deleteMany({ where: { userId } });
      await tx.customerFavorite.deleteMany({ where: { userId } });
      await tx.cart.deleteMany({ where: { userId } });
      await tx.deviceToken.deleteMany({ where: { userId } });
      await tx.refreshToken.deleteMany({ where: { userId } });
      await tx.otpChallenge.deleteMany({ where: { identifier: userId } });
      await tx.notification.deleteMany({ where: { userId } });

      await tx.order.updateMany({
        where: { userId },
        data: { specialNotes: null },
      });

      await tx.review.updateMany({
        where: { userId },
        data: { comment: '[DELETED]' },
      });

      const driverProfile = await tx.driverProfile.findUnique({
        where: { userId },
      });
      if (driverProfile) {
        await tx.driverVehicle.deleteMany({ where: { driverId: driverProfile.id } });
        await tx.driverDocument.deleteMany({ where: { driverId: driverProfile.id } });
        await tx.driverProfile.update({
          where: { userId },
          data: {
            currentLat: null,
            currentLng: null,
            status: 'BANNED',
          },
        });
      }

      await tx.consentRecord.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
```

- [ ] **Step 2: Verify compilation**

Run:
```bash
cd apps/api && npx tsc --noEmit
```
Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/modules/compliance/compliance.service.ts
git commit -m "feat(compliance): add GDPR data export and anonymization service"
```

---

### Task 8: Compliance Controller + Module + App Registration

**Files:**
- Create: `apps/api/src/modules/compliance/compliance.controller.ts`
- Create: `apps/api/src/modules/compliance/compliance.module.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create compliance.controller.ts**

Create `apps/api/src/modules/compliance/compliance.controller.ts`:

```typescript
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, ConsentType } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from './audit.service';
import { ConsentService } from './consent.service';
import { ComplianceService } from './compliance.service';
import { AuditLogQueryDto } from './dto/audit.dto';
import { AcceptConsentDto } from './dto/consent.dto';
import { DataRequestListQueryDto } from './dto/data-request.dto';
import { Request } from 'express';

@ApiTags('compliance')
@ApiBearerAuth()
@Controller('compliance')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ComplianceController {
  constructor(
    private readonly auditService: AuditService,
    private readonly consentService: ConsentService,
    private readonly complianceService: ComplianceService,
  ) {}

  // ─── Audit Logs (Admin) ───

  @Get('audit-logs')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Query audit logs' })
  async queryAuditLogs(@Query() query: AuditLogQueryDto) {
    const result = await this.auditService.query(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('audit-logs/:entityType/:entityId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Get audit trail for a specific entity' })
  async getEntityTrail(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
  ) {
    return this.auditService.getEntityTrail(entityType, entityId);
  }

  // ─── Consent ───

  @Post('consent')
  @ApiOperation({ summary: 'Accept consent/T&C' })
  async acceptConsent(
    @CurrentUser() user: { id: string },
    @Body() dto: AcceptConsentDto,
    @Req() req: Request,
  ) {
    const ip = req.ip ?? undefined;
    const userAgent = req.headers['user-agent'] ?? undefined;
    return {
      data: await this.consentService.accept(user.id, dto, ip, userAgent),
    };
  }

  @Delete('consent/:type')
  @ApiOperation({ summary: 'Revoke consent' })
  async revokeConsent(
    @CurrentUser() user: { id: string },
    @Param('type') type: ConsentType,
  ) {
    return { data: await this.consentService.revoke(user.id, type) };
  }

  @Get('consent/me')
  @ApiOperation({ summary: 'List my consent records' })
  async myConsent(@CurrentUser() user: { id: string }) {
    return this.consentService.listByUser(user.id);
  }

  // ─── Data Requests (User) ───

  @Post('data-requests/export')
  @Roles(UserRole.CUSTOMER, UserRole.DRIVER)
  @ApiOperation({ summary: 'Request data export (GDPR)' })
  async requestExport(@CurrentUser() user: { id: string }) {
    return { data: await this.complianceService.requestExport(user.id) };
  }

  @Post('data-requests/deletion')
  @Roles(UserRole.CUSTOMER, UserRole.DRIVER)
  @ApiOperation({ summary: 'Request account deletion (GDPR)' })
  async requestDeletion(@CurrentUser() user: { id: string }) {
    return { data: await this.complianceService.requestDeletion(user.id) };
  }

  @Get('data-requests/me')
  @Roles(UserRole.CUSTOMER, UserRole.DRIVER)
  @ApiOperation({ summary: 'List my data requests' })
  async myDataRequests(@CurrentUser() user: { id: string }) {
    return this.complianceService.listMyRequests(user.id);
  }

  // ─── Data Requests (Admin) ───

  @Get('data-requests')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List all data requests (admin)' })
  async listAllDataRequests(@Query() query: DataRequestListQueryDto) {
    const result = await this.complianceService.listAllRequests(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Patch('data-requests/:id/process')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Process a data request (admin)' })
  async processDataRequest(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
  ) {
    return { data: await this.complianceService.processRequest(id, user.id) };
  }
}
```

- [ ] **Step 2: Create compliance.module.ts**

Create `apps/api/src/modules/compliance/compliance.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ComplianceController } from './compliance.controller';
import { AuditService } from './audit.service';
import { ConsentService } from './consent.service';
import { ComplianceService } from './compliance.service';

@Module({
  controllers: [ComplianceController],
  providers: [AuditService, ConsentService, ComplianceService],
  exports: [AuditService, ConsentService, ComplianceService],
})
export class ComplianceModule {}
```

- [ ] **Step 3: Register ComplianceModule in AppModule**

Add import to `apps/api/src/app.module.ts`. Add this import line after the SearchModule import:

```typescript
import { ComplianceModule } from './modules/compliance/compliance.module';
```

Add `ComplianceModule` to the `imports` array after `SearchModule`.

- [ ] **Step 4: Verify the app compiles**

Run:
```bash
cd apps/api && npx tsc --noEmit
```
Expected: No type errors.

- [ ] **Step 5: Run existing test suite to check for regressions**

Run:
```bash
cd apps/api && npx vitest run test/notifications.e2e-spec.ts --reporter=verbose
```
Expected: All existing tests still pass.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/modules/compliance/ apps/api/src/app.module.ts
git commit -m "feat(compliance): add compliance controller, module, and register in app"
```

---

### Task 9: Audit Log E2E Tests

**Files:**
- Create: `apps/api/test/compliance-audit.e2e-spec.ts`

- [ ] **Step 1: Write audit log e2e tests**

Create `apps/api/test/compliance-audit.e2e-spec.ts`:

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

describe('Compliance — Audit Logs (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const mockSms = new MockSmsAdapter();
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

    slug = `audit-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Audit Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // Wait briefly for fire-and-forget audit logs to flush
    await new Promise((r) => setTimeout(r, 200));
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.consentRecord.deleteMany({ where: { tenantId } });
      await prisma.dataRequest.deleteMany({ where: { tenantId } });
      await prisma.notification.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  it('GET /compliance/audit-logs — admin lists audit logs created by signup → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.meta.total).toBeGreaterThan(0);
  });

  it('GET /compliance/audit-logs — filters by entityType → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs?entityType=User')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    for (const log of res.body.data) {
      expect(log.entityType).toBe('User');
    }
  });

  it('GET /compliance/audit-logs — filters by action → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs?action=CREATE')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    for (const log of res.body.data) {
      expect(log.action).toBe('CREATE');
    }
  });

  it('GET /compliance/audit-logs/:entityType/:entityId — entity trail → 200', async () => {
    // Find an audit log to query its entity trail
    const logsRes = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs?limit=1')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const firstLog = logsRes.body.data[0];
    expect(firstLog).toBeTruthy();

    const res = await request(app.getHttpServer())
      .get(`/api/v1/compliance/audit-logs/${firstLog.entityType}/${firstLog.entityId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0].entityType).toBe(firstLog.entityType);
    expect(res.body.data[0].entityId).toBe(firstLog.entityId);
  });

  it('GET /compliance/audit-logs — pagination works → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs?page=1&limit=1')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeLessThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThan(0);
  });

  it('GET /compliance/audit-logs — no auth → 401', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs')
      .set('X-Tenant-Slug', slug)
      .expect(401);
  });
});
```

- [ ] **Step 2: Run audit tests**

Run:
```bash
cd apps/api && npx vitest run test/compliance-audit.e2e-spec.ts --reporter=verbose
```
Expected: All 6 tests pass.

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/compliance-audit.e2e-spec.ts
git commit -m "test(compliance): add audit log e2e tests"
```

---

### Task 10: Consent E2E Tests

**Files:**
- Create: `apps/api/test/compliance-consent.e2e-spec.ts`

- [ ] **Step 1: Write consent e2e tests**

Create `apps/api/test/compliance-consent.e2e-spec.ts`:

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

describe('Compliance — Consent (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let customerToken: string;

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

    slug = `consent-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Consent Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;

    // Create customer via OTP
    const phone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone, countryCode: 'EG' })
      .expect(202);

    const code = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code })
      .expect(200);
    customerToken = verifyRes.body.data.accessToken;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.consentRecord.deleteMany({ where: { tenantId } });
      await prisma.dataRequest.deleteMany({ where: { tenantId } });
      await prisma.notification.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  it('POST /compliance/consent — accept T&C → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/compliance/consent')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'TERMS_OF_SERVICE', version: 'v1.0' })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      type: 'TERMS_OF_SERVICE',
      version: 'v1.0',
      revokedAt: null,
    });
  });

  it('POST /compliance/consent — duplicate same type+version → 409', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/compliance/consent')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'TERMS_OF_SERVICE', version: 'v1.0' })
      .expect(409);
  });

  it('POST /compliance/consent — accept different type → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/compliance/consent')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'PRIVACY_POLICY', version: 'v1.0' })
      .expect(201);

    expect(res.body.data.type).toBe('PRIVACY_POLICY');
  });

  it('GET /compliance/consent/me — list consent records → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/consent/me')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(2);
  });

  it('DELETE /compliance/consent/:type — revoke consent → 200', async () => {
    const res = await request(app.getHttpServer())
      .delete('/api/v1/compliance/consent/PRIVACY_POLICY')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.revokedAt).toBeTruthy();
  });

  it('DELETE /compliance/consent/:type — revoke nonexistent → 404', async () => {
    await request(app.getHttpServer())
      .delete('/api/v1/compliance/consent/MARKETING_EMAILS')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(404);
  });
});
```

- [ ] **Step 2: Run consent tests**

Run:
```bash
cd apps/api && npx vitest run test/compliance-consent.e2e-spec.ts --reporter=verbose
```
Expected: All 6 tests pass.

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/compliance-consent.e2e-spec.ts
git commit -m "test(compliance): add consent e2e tests"
```

---

### Task 11: GDPR E2E Tests

**Files:**
- Create: `apps/api/test/compliance-gdpr.e2e-spec.ts`

- [ ] **Step 1: Write GDPR e2e tests**

Create `apps/api/test/compliance-gdpr.e2e-spec.ts`:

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

describe('Compliance — GDPR (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let customerId: string;
  let deletionRequestId: string;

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

    slug = `gdpr-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'GDPR Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // Create customer via OTP
    const phone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone, countryCode: 'EG' })
      .expect(202);

    const code = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code })
      .expect(200);
    customerToken = verifyRes.body.data.accessToken;

    const customer = await prisma.user.findFirst({
      where: { tenantId, role: 'CUSTOMER' },
    });
    customerId = customer!.id;

    // Accept consent so anonymization can revoke it
    await request(app.getHttpServer())
      .post('/api/v1/compliance/consent')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'TERMS_OF_SERVICE', version: 'v1.0' })
      .expect(201);
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.consentRecord.deleteMany({ where: { tenantId } });
      await prisma.dataRequest.deleteMany({ where: { tenantId } });
      await prisma.notification.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  it('POST /compliance/data-requests/export — customer exports data → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/compliance/data-requests/export')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    expect(res.body.data).toHaveProperty('requestId');
    expect(res.body.data).toHaveProperty('data');
    expect(res.body.data.data).toHaveProperty('user');
    expect(res.body.data.data.user.id).toBe(customerId);
    expect(res.body.data.data).toHaveProperty('addresses');
    expect(res.body.data.data).toHaveProperty('orders');
    expect(res.body.data.data).toHaveProperty('consentRecords');
  });

  it('POST /compliance/data-requests/export — no passwordHash in export → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/compliance/data-requests/export')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    expect(res.body.data.data.user).not.toHaveProperty('passwordHash');
  });

  it('POST /compliance/data-requests/deletion — customer requests deletion → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/compliance/data-requests/deletion')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      type: 'DELETION',
      status: 'PENDING',
    });

    deletionRequestId = res.body.data.id;
  });

  it('POST /compliance/data-requests/deletion — duplicate while pending → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/compliance/data-requests/deletion')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(400);
  });

  it('GET /compliance/data-requests/me — customer sees own requests → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/data-requests/me')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /compliance/data-requests — admin lists requests → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/data-requests')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('PATCH /compliance/data-requests/:id/process — admin processes deletion → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/compliance/data-requests/${deletionRequestId}/process`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data).toMatchObject({
      requestId: deletionRequestId,
      status: 'completed',
    });

    // Verify user was anonymized
    const user = await prisma.user.findUnique({ where: { id: customerId } });
    expect(user!.fullName).toBe('[DELETED]');
    expect(user!.phone).toBeNull();
    expect(user!.passwordHash).toBeNull();
    expect(user!.status).toBe('DELETED');
    expect(user!.deletedAt).toBeTruthy();
  });

  it('verify anonymization revoked consent records', async () => {
    const consents = await prisma.consentRecord.findMany({
      where: { userId: customerId },
    });

    for (const consent of consents) {
      expect(consent.revokedAt).toBeTruthy();
    }
  });
});
```

- [ ] **Step 2: Run GDPR tests**

Run:
```bash
cd apps/api && npx vitest run test/compliance-gdpr.e2e-spec.ts --reporter=verbose
```
Expected: All 8 tests pass.

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/compliance-gdpr.e2e-spec.ts
git commit -m "test(compliance): add GDPR export and anonymization e2e tests"
```

---

### Task 12: Full Regression Test

**Files:** None (validation only)

- [ ] **Step 1: Run the entire test suite**

Run:
```bash
cd apps/api && npx vitest run --reporter=verbose
```
Expected: All tests pass (previous 406 + new ~20 compliance tests).

- [ ] **Step 2: Verify test count**

Expected approximate counts:
- `compliance-audit.e2e-spec.ts`: 6 tests
- `compliance-consent.e2e-spec.ts`: 6 tests
- `compliance-gdpr.e2e-spec.ts`: 8 tests
- All existing tests: still passing

- [ ] **Step 3: Final commit if any fixes were needed**

```bash
git add -A
git commit -m "fix(compliance): address test feedback from full regression"
```
Only run this if changes were made. Skip if everything passed cleanly.

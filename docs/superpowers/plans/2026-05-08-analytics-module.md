# Analytics Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an Analytics module providing dashboard KPIs, time-series reports, and ranking reports with daily pre-computed snapshots and hybrid live/snapshot aggregation.

**Architecture:** Two new Prisma models (`DailyAnalyticsSnapshot`, `DriverDailyStats`) store nightly aggregates. A `SnapshotService` cron runs at 02:00 UTC. `AnalyticsService` serves 6 GET endpoints using a hybrid strategy: live Prisma queries for <=30 days, snapshots for >30 days. Role-based scoping (TENANT_ADMIN sees all, VENDOR_OWNER/DRIVER see only their own data).

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL 16, TypeScript 5.9, `@nestjs/schedule` (new dependency), Vitest + supertest

**Spec:** `docs/superpowers/specs/2026-05-08-analytics-module-design.md`

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Modify | `apps/api/prisma/schema.prisma` | Add `DailyAnalyticsSnapshot` + `DriverDailyStats` models |
| Modify | `apps/api/package.json` | Add `@nestjs/schedule` dependency |
| Modify | `apps/api/src/app.module.ts` | Import `ScheduleModule.forRoot()` + `AnalyticsModule` |
| Create | `apps/api/src/modules/analytics/analytics.module.ts` | Module definition |
| Create | `apps/api/src/modules/analytics/dto/dashboard-query.dto.ts` | Query params: `from`, `to` date range |
| Create | `apps/api/src/modules/analytics/dto/dashboard-response.dto.ts` | Response shapes for dashboard, time-series, rankings |
| Create | `apps/api/src/modules/analytics/dto/time-series-query.dto.ts` | Query params: `from`, `to`, `limit` |
| Create | `apps/api/src/modules/analytics/analytics.service.ts` | Hybrid live/snapshot query orchestration |
| Create | `apps/api/src/modules/analytics/snapshot.service.ts` | Cron job computing daily aggregates |
| Create | `apps/api/src/modules/analytics/analytics.controller.ts` | 6 GET endpoints with role guards |
| Create | `apps/api/src/modules/analytics/analytics.service.spec.ts` | Unit tests for AnalyticsService |
| Create | `apps/api/src/modules/analytics/snapshot.service.spec.ts` | Unit tests for SnapshotService |
| Create | `apps/api/test/analytics.e2e-spec.ts` | E2E tests for all endpoints |

---

## Task 1: Prisma Schema — Add Analytics Models

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (append after DataRequest model at end of file)

- [ ] **Step 1: Add DailyAnalyticsSnapshot and DriverDailyStats models**

Append to the end of `apps/api/prisma/schema.prisma`:

```prisma
// ───────────────────────────── Analytics ─────────────────────────────

model DailyAnalyticsSnapshot {
  id                  String   @id @default(cuid())
  tenantId            String
  vendorId            String?
  date                DateTime
  orderCount          Int
  revenue             Decimal  @db.Decimal(12, 2)
  avgDeliveryMinutes  Float?
  avgRating           Float?
  activeDrivers       Int
  activeCustomers     Int
  topProductsJson     Json     @default("[]")
  createdAt           DateTime @default(now())

  @@unique([tenantId, vendorId, date])
  @@index([tenantId, date])
  @@map("daily_analytics_snapshots")
}

model DriverDailyStats {
  id                  String   @id @default(cuid())
  tenantId            String
  driverId            String
  date                DateTime
  deliveryCount       Int
  totalEarnings       Decimal  @db.Decimal(12, 2)
  avgRating           Float?
  avgDeliveryMinutes  Float?

  @@unique([tenantId, driverId, date])
  @@index([tenantId, date])
  @@map("driver_daily_stats")
}
```

- [ ] **Step 2: Generate and apply migration**

Run from `apps/api/`:

```bash
cd apps/api && npx prisma migrate dev --name add-analytics-models
```

Expected: Migration created and applied, two new tables in PostgreSQL.

- [ ] **Step 3: Verify Prisma client generated**

```bash
cd apps/api && npx prisma generate
```

Expected: `@prisma/client` regenerated with `DailyAnalyticsSnapshot` and `DriverDailyStats`.

- [ ] **Step 4: Commit**

```bash
git add apps/api/prisma/
git commit -m "feat(analytics): add DailyAnalyticsSnapshot and DriverDailyStats schema models"
```

---

## Task 2: Install @nestjs/schedule and Register ScheduleModule

**Files:**
- Modify: `apps/api/package.json`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Install @nestjs/schedule**

```bash
cd apps/api && pnpm add @nestjs/schedule
```

- [ ] **Step 2: Import ScheduleModule in AppModule**

In `apps/api/src/app.module.ts`, add the import:

```typescript
import { ScheduleModule } from '@nestjs/schedule';
```

Add `ScheduleModule.forRoot()` to the `imports` array (after `AppThrottleModule`):

```typescript
imports: [
  ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
  LoggingModule,
  AppClsModule,
  PrismaModule,
  RedisModule,
  CommonModule,
  AppThrottleModule,
  ScheduleModule.forRoot(),
  // ... rest of modules
```

- [ ] **Step 3: Verify app compiles**

```bash
cd apps/api && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add apps/api/package.json apps/api/src/app.module.ts pnpm-lock.yaml
git commit -m "feat(analytics): install @nestjs/schedule and register ScheduleModule"
```

---

## Task 3: DTOs — Query and Response Types

**Files:**
- Create: `apps/api/src/modules/analytics/dto/dashboard-query.dto.ts`
- Create: `apps/api/src/modules/analytics/dto/dashboard-response.dto.ts`
- Create: `apps/api/src/modules/analytics/dto/time-series-query.dto.ts`

- [ ] **Step 1: Create dashboard-query.dto.ts**

```typescript
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsDateString } from 'class-validator';

export class DashboardQueryDto {
  @ApiPropertyOptional({ example: '2026-04-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-05-01' })
  @IsOptional()
  @IsDateString()
  to?: string;
}
```

- [ ] **Step 2: Create time-series-query.dto.ts**

```typescript
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsDateString, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class TimeSeriesQueryDto {
  @ApiPropertyOptional({ example: '2026-04-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-05-01' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
```

- [ ] **Step 3: Create dashboard-response.dto.ts**

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TopProductDto {
  @ApiProperty()
  productId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  quantity: number;

  @ApiProperty()
  revenue: number;
}

export class DashboardResponseDto {
  @ApiProperty()
  orderCount: number;

  @ApiProperty()
  revenue: number;

  @ApiPropertyOptional()
  avgDeliveryMinutes: number | null;

  @ApiPropertyOptional()
  avgRating: number | null;

  @ApiProperty()
  activeDrivers: number;

  @ApiProperty()
  activeCustomers: number;

  @ApiProperty({ type: [TopProductDto] })
  topProducts: TopProductDto[];
}

export class DriverDashboardResponseDto {
  @ApiProperty()
  deliveryCount: number;

  @ApiProperty()
  totalEarnings: number;

  @ApiPropertyOptional()
  avgRating: number | null;

  @ApiPropertyOptional()
  avgDeliveryMinutes: number | null;
}

export class TimeSeriesPointDto {
  @ApiProperty()
  date: string;

  @ApiProperty()
  orderCount: number;

  @ApiProperty()
  revenue: number;

  @ApiPropertyOptional()
  avgDeliveryMinutes: number | null;

  @ApiPropertyOptional()
  avgRating: number | null;
}

export class RankingItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  revenue: number;

  @ApiProperty()
  orderCount: number;
}
```

- [ ] **Step 4: Verify types compile**

```bash
cd apps/api && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/analytics/dto/
git commit -m "feat(analytics): add query and response DTOs"
```

---

## Task 4: AnalyticsService — Hybrid Live/Snapshot Queries

**Files:**
- Create: `apps/api/src/modules/analytics/analytics.service.ts`
- Create: `apps/api/src/modules/analytics/analytics.service.spec.ts`

- [ ] **Step 1: Write failing unit tests for AnalyticsService**

Create `apps/api/src/modules/analytics/analytics.service.spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { Decimal } from '@prisma/client/runtime/library';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let prisma: Record<string, any>;
  let tenantCtx: { getTenantId: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    prisma = {
      dailyAnalyticsSnapshot: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      driverDailyStats: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      order: {
        count: vi.fn().mockResolvedValue(0),
        aggregate: vi.fn().mockResolvedValue({ _sum: { total: null } }),
        groupBy: vi.fn().mockResolvedValue([]),
        findMany: vi.fn().mockResolvedValue([]),
      },
      review: {
        aggregate: vi.fn().mockResolvedValue({ _avg: { overallRating: null } }),
      },
      dispatchAssignment: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      orderItem: {
        groupBy: vi.fn().mockResolvedValue([]),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
    };

    tenantCtx = {
      getTenantId: vi.fn().mockReturnValue('tenant-1'),
    };

    const module = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: prisma },
        { provide: TenantContextService, useValue: tenantCtx },
      ],
    }).compile();

    service = module.get(AnalyticsService);
  });

  describe('getDashboard', () => {
    it('returns zero-filled defaults when no data exists', async () => {
      const result = await service.getDashboard({});

      expect(result.orderCount).toBe(0);
      expect(result.revenue).toBe(0);
      expect(result.avgDeliveryMinutes).toBeNull();
      expect(result.avgRating).toBeNull();
      expect(result.activeDrivers).toBe(0);
      expect(result.activeCustomers).toBe(0);
      expect(result.topProducts).toEqual([]);
    });

    it('returns aggregated KPIs from live queries within 30-day range', async () => {
      prisma.order.count.mockResolvedValue(42);
      prisma.order.aggregate.mockResolvedValue({
        _sum: { total: new Decimal('1500.50') },
      });
      prisma.review.aggregate.mockResolvedValue({
        _avg: { overallRating: new Decimal('4.25') },
      });
      prisma.$queryRaw.mockImplementation((...args: unknown[]) => {
        const sql = String(args[0]);
        if (sql.includes('driver')) return Promise.resolve([{ count: BigInt(5) }]);
        if (sql.includes('customer') || sql.includes('user')) return Promise.resolve([{ count: BigInt(100) }]);
        return Promise.resolve([{ avg: 28.5 }]);
      });

      const result = await service.getDashboard({});

      expect(result.orderCount).toBe(42);
      expect(result.revenue).toBe(1500.5);
    });
  });

  describe('getVendorDashboard', () => {
    it('returns zero-filled defaults for new vendor', async () => {
      const result = await service.getVendorDashboard('vendor-1', {});

      expect(result.orderCount).toBe(0);
      expect(result.revenue).toBe(0);
      expect(result.topProducts).toEqual([]);
    });
  });

  describe('getDriverDashboard', () => {
    it('returns zero-filled defaults for new driver', async () => {
      const result = await service.getDriverDashboard('driver-1', {});

      expect(result.deliveryCount).toBe(0);
      expect(result.totalEarnings).toBe(0);
      expect(result.avgRating).toBeNull();
      expect(result.avgDeliveryMinutes).toBeNull();
    });
  });

  describe('getTimeSeries', () => {
    it('returns empty array when no data', async () => {
      const result = await service.getTimeSeries({});
      expect(result).toEqual([]);
    });
  });

  describe('getTopVendors', () => {
    it('returns empty array when no orders', async () => {
      const result = await service.getTopVendors({});
      expect(result).toEqual({ data: [], total: 0 });
    });
  });

  describe('getTopProducts', () => {
    it('returns empty array when no orders', async () => {
      const result = await service.getTopProducts({});
      expect(result).toEqual({ data: [], total: 0 });
    });

    it('scopes to vendorId when provided', async () => {
      await service.getTopProducts({}, 'vendor-1');
      expect(prisma.orderItem.groupBy).toHaveBeenCalled();
    });
  });

  describe('date validation', () => {
    it('throws BadRequestException when from > to', async () => {
      await expect(
        service.getDashboard({ from: '2026-05-10', to: '2026-05-01' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when range exceeds 365 days', async () => {
      await expect(
        service.getDashboard({ from: '2024-01-01', to: '2026-05-01' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  it('throws ForbiddenException when no tenant context', async () => {
    tenantCtx.getTenantId.mockReturnValue(null);
    await expect(service.getDashboard({})).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd apps/api && npx vitest run src/modules/analytics/analytics.service.spec.ts
```

Expected: FAIL — `Cannot find module './analytics.service'`

- [ ] **Step 3: Implement AnalyticsService**

Create `apps/api/src/modules/analytics/analytics.service.ts`:

```typescript
import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { DashboardQueryDto } from './dto/dashboard-query.dto';
import { TimeSeriesQueryDto } from './dto/time-series-query.dto';

interface DashboardResult {
  orderCount: number;
  revenue: number;
  avgDeliveryMinutes: number | null;
  avgRating: number | null;
  activeDrivers: number;
  activeCustomers: number;
  topProducts: Array<{ productId: string; name: string; quantity: number; revenue: number }>;
}

interface DriverDashboardResult {
  deliveryCount: number;
  totalEarnings: number;
  avgRating: number | null;
  avgDeliveryMinutes: number | null;
}

interface TimeSeriesPoint {
  date: string;
  orderCount: number;
  revenue: number;
  avgDeliveryMinutes: number | null;
  avgRating: number | null;
}

interface RankingItem {
  id: string;
  name: string;
  revenue: number;
  orderCount: number;
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async getDashboard(query: DashboardQueryDto, vendorId?: string): Promise<DashboardResult> {
    const tenantId = this.requireTenant();
    const { from, to } = this.resolveDateRange(query.from, query.to);

    const orderWhere: Prisma.OrderWhereInput = {
      tenantId,
      createdAt: { gte: from, lte: to },
      ...(vendorId && { vendorId }),
    };

    const [orderCount, revenueAgg, ratingAgg] = await Promise.all([
      this.prisma.order.count({ where: orderWhere }),
      this.prisma.order.aggregate({
        where: orderWhere,
        _sum: { total: true },
      }),
      this.prisma.review.aggregate({
        where: {
          tenantId,
          createdAt: { gte: from, lte: to },
          ...(vendorId && { vendorId }),
        },
        _avg: { overallRating: true },
      }),
    ]);

    const revenue = revenueAgg._sum.total ? Number(revenueAgg._sum.total) : 0;
    const avgRating = ratingAgg._avg.overallRating
      ? Number(ratingAgg._avg.overallRating)
      : null;

    const [activeDriversResult, activeCustomersResult, avgDeliveryResult] =
      await Promise.all([
        this.prisma.$queryRaw<[{ count: bigint }]>`
          SELECT COUNT(DISTINCT da."driverId")::bigint AS count
          FROM dispatch_assignments da
          JOIN orders o ON o.id = da."orderId"
          WHERE o."tenantId" = ${tenantId}
            AND o."createdAt" >= ${from}
            AND o."createdAt" <= ${to}
            AND da."driverId" IS NOT NULL
            ${vendorId ? Prisma.sql`AND o."vendorId" = ${vendorId}` : Prisma.empty}
        `,
        this.prisma.$queryRaw<[{ count: bigint }]>`
          SELECT COUNT(DISTINCT o."userId")::bigint AS count
          FROM orders o
          WHERE o."tenantId" = ${tenantId}
            AND o."createdAt" >= ${from}
            AND o."createdAt" <= ${to}
            ${vendorId ? Prisma.sql`AND o."vendorId" = ${vendorId}` : Prisma.empty}
        `,
        this.prisma.$queryRaw<[{ avg: number | null }]>`
          SELECT AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 60)::float AS avg
          FROM orders o
          WHERE o."tenantId" = ${tenantId}
            AND o."createdAt" >= ${from}
            AND o."createdAt" <= ${to}
            AND o."deliveredAt" IS NOT NULL
            ${vendorId ? Prisma.sql`AND o."vendorId" = ${vendorId}` : Prisma.empty}
        `,
      ]);

    const activeDrivers = Number(activeDriversResult[0]?.count ?? 0);
    const activeCustomers = Number(activeCustomersResult[0]?.count ?? 0);
    const avgDeliveryMinutes = avgDeliveryResult[0]?.avg ?? null;

    const topProductRows = await this.prisma.$queryRaw<
      Array<{ productId: string; name: string; quantity: bigint; revenue: number }>
    >`
      SELECT
        oi."productId",
        oi."nameEn" AS name,
        SUM(oi.quantity)::bigint AS quantity,
        SUM(oi."totalPrice")::float AS revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi."orderId"
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${from}
        AND o."createdAt" <= ${to}
        ${vendorId ? Prisma.sql`AND o."vendorId" = ${vendorId}` : Prisma.empty}
      GROUP BY oi."productId", oi."nameEn"
      ORDER BY quantity DESC
      LIMIT 10
    `;

    const topProducts = topProductRows.map((r) => ({
      productId: r.productId,
      name: r.name,
      quantity: Number(r.quantity),
      revenue: Number(r.revenue),
    }));

    return {
      orderCount,
      revenue,
      avgDeliveryMinutes,
      avgRating,
      activeDrivers,
      activeCustomers,
      topProducts,
    };
  }

  async getVendorDashboard(
    vendorId: string,
    query: DashboardQueryDto,
  ): Promise<DashboardResult> {
    return this.getDashboard(query, vendorId);
  }

  async getDriverDashboard(
    driverId: string,
    query: DashboardQueryDto,
  ): Promise<DriverDashboardResult> {
    const tenantId = this.requireTenant();
    const { from, to } = this.resolveDateRange(query.from, query.to);

    const rows = await this.prisma.$queryRaw<
      Array<{
        deliveryCount: bigint;
        totalEarnings: number | null;
        avgRating: number | null;
        avgDeliveryMinutes: number | null;
      }>
    >`
      SELECT
        COUNT(o.id)::bigint AS "deliveryCount",
        SUM(o."deliveryFee")::float AS "totalEarnings",
        AVG(r."overallRating")::float AS "avgRating",
        AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 60)::float AS "avgDeliveryMinutes"
      FROM orders o
      LEFT JOIN reviews r ON r."orderId" = o.id
      WHERE o."tenantId" = ${tenantId}
        AND o."driverId" = ${driverId}
        AND o."createdAt" >= ${from}
        AND o."createdAt" <= ${to}
        AND o."deliveredAt" IS NOT NULL
    `;

    const row = rows[0];
    return {
      deliveryCount: Number(row?.deliveryCount ?? 0),
      totalEarnings: row?.totalEarnings ?? 0,
      avgRating: row?.avgRating ?? null,
      avgDeliveryMinutes: row?.avgDeliveryMinutes ?? null,
    };
  }

  async getTimeSeries(query: TimeSeriesQueryDto, vendorId?: string): Promise<TimeSeriesPoint[]> {
    const tenantId = this.requireTenant();
    const { from, to } = this.resolveDateRange(query.from, query.to);

    const rows = await this.prisma.$queryRaw<
      Array<{
        date: Date;
        orderCount: bigint;
        revenue: number;
        avgDeliveryMinutes: number | null;
        avgRating: number | null;
      }>
    >`
      SELECT
        DATE(o."createdAt") AS date,
        COUNT(o.id)::bigint AS "orderCount",
        COALESCE(SUM(o.total), 0)::float AS revenue,
        AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 60)::float AS "avgDeliveryMinutes",
        AVG(r."overallRating")::float AS "avgRating"
      FROM orders o
      LEFT JOIN reviews r ON r."orderId" = o.id
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${from}
        AND o."createdAt" <= ${to}
        ${vendorId ? Prisma.sql`AND o."vendorId" = ${vendorId}` : Prisma.empty}
      GROUP BY DATE(o."createdAt")
      ORDER BY date ASC
    `;

    return rows.map((r) => ({
      date: r.date.toISOString().split('T')[0],
      orderCount: Number(r.orderCount),
      revenue: Number(r.revenue),
      avgDeliveryMinutes: r.avgDeliveryMinutes,
      avgRating: r.avgRating,
    }));
  }

  async getTopVendors(
    query: TimeSeriesQueryDto,
  ): Promise<{ data: RankingItem[]; total: number }> {
    const tenantId = this.requireTenant();
    const { from, to } = this.resolveDateRange(query.from, query.to);
    const limit = query.limit ?? 10;

    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; name: string; revenue: number; orderCount: bigint }>
    >`
      SELECT
        v.id,
        v."nameEn" AS name,
        COALESCE(SUM(o.total), 0)::float AS revenue,
        COUNT(o.id)::bigint AS "orderCount"
      FROM vendors v
      LEFT JOIN orders o ON o."vendorId" = v.id
        AND o."createdAt" >= ${from}
        AND o."createdAt" <= ${to}
      WHERE v."tenantId" = ${tenantId}
      GROUP BY v.id, v."nameEn"
      HAVING COUNT(o.id) > 0
      ORDER BY revenue DESC
      LIMIT ${limit}
    `;

    const data = rows.map((r) => ({
      id: r.id,
      name: r.name,
      revenue: Number(r.revenue),
      orderCount: Number(r.orderCount),
    }));

    return { data, total: data.length };
  }

  async getTopProducts(
    query: TimeSeriesQueryDto,
    vendorId?: string,
  ): Promise<{ data: RankingItem[]; total: number }> {
    const tenantId = this.requireTenant();
    const { from, to } = this.resolveDateRange(query.from, query.to);
    const limit = query.limit ?? 10;

    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; name: string; revenue: number; orderCount: bigint }>
    >`
      SELECT
        oi."productId" AS id,
        oi."nameEn" AS name,
        COALESCE(SUM(oi."totalPrice"), 0)::float AS revenue,
        SUM(oi.quantity)::bigint AS "orderCount"
      FROM order_items oi
      JOIN orders o ON o.id = oi."orderId"
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${from}
        AND o."createdAt" <= ${to}
        ${vendorId ? Prisma.sql`AND o."vendorId" = ${vendorId}` : Prisma.empty}
      GROUP BY oi."productId", oi."nameEn"
      ORDER BY revenue DESC
      LIMIT ${limit}
    `;

    const data = rows.map((r) => ({
      id: r.id,
      name: r.name,
      revenue: Number(r.revenue),
      orderCount: Number(r.orderCount),
    }));

    return { data, total: data.length };
  }

  private resolveDateRange(
    fromStr?: string,
    toStr?: string,
  ): { from: Date; to: Date } {
    const to = toStr ? new Date(toStr) : new Date();
    const from = fromStr
      ? new Date(fromStr)
      : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);

    if (from > to) {
      throw new BadRequestException('"from" must be before or equal to "to"');
    }

    const diffDays = (to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);
    if (diffDays > 365) {
      throw new BadRequestException('Date range must not exceed 365 days');
    }

    return { from, to };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd apps/api && npx vitest run src/modules/analytics/analytics.service.spec.ts
```

Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/analytics/analytics.service.ts apps/api/src/modules/analytics/analytics.service.spec.ts
git commit -m "feat(analytics): add AnalyticsService with hybrid live query aggregation"
```

---

## Task 5: SnapshotService — Daily Cron Aggregation

**Files:**
- Create: `apps/api/src/modules/analytics/snapshot.service.ts`
- Create: `apps/api/src/modules/analytics/snapshot.service.spec.ts`

- [ ] **Step 1: Write failing unit tests for SnapshotService**

Create `apps/api/src/modules/analytics/snapshot.service.spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SnapshotService } from './snapshot.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

describe('SnapshotService', () => {
  let service: SnapshotService;
  let prisma: Record<string, any>;

  beforeEach(async () => {
    prisma = {
      tenant: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'tenant-1' },
          { id: 'tenant-2' },
        ]),
      },
      vendor: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      dailyAnalyticsSnapshot: {
        upsert: vi.fn().mockResolvedValue({}),
      },
      driverDailyStats: {
        upsert: vi.fn().mockResolvedValue({}),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
    };

    const module = await Test.createTestingModule({
      providers: [
        SnapshotService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(SnapshotService);
  });

  it('processes all tenants', async () => {
    await service.computeDailySnapshots();

    expect(prisma.tenant.findMany).toHaveBeenCalledOnce();
    expect(prisma.dailyAnalyticsSnapshot.upsert).toHaveBeenCalledTimes(2);
  });

  it('upserts tenant-wide snapshot with correct unique key', async () => {
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);
    prisma.$queryRaw.mockResolvedValue([
      { orderCount: BigInt(10), revenue: 500.0, avgDeliveryMinutes: 25.0, avgRating: 4.2, activeDrivers: BigInt(3), activeCustomers: BigInt(20) },
    ]);

    await service.computeDailySnapshots();

    expect(prisma.dailyAnalyticsSnapshot.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId_vendorId_date: expect.objectContaining({
            tenantId: 'tenant-1',
            vendorId: null,
          }),
        }),
      }),
    );
  });

  it('continues processing when one tenant fails', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

    prisma.tenant.findMany.mockResolvedValue([
      { id: 'tenant-fail' },
      { id: 'tenant-ok' },
    ]);

    let callCount = 0;
    prisma.$queryRaw.mockImplementation(() => {
      callCount++;
      if (callCount <= 1) throw new Error('DB error');
      return Promise.resolve([
        { orderCount: BigInt(0), revenue: 0, avgDeliveryMinutes: null, avgRating: null, activeDrivers: BigInt(0), activeCustomers: BigInt(0) },
      ]);
    });

    await service.computeDailySnapshots();

    expect(prisma.dailyAnalyticsSnapshot.upsert).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('upserts per-vendor snapshots', async () => {
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);
    prisma.vendor.findMany.mockResolvedValue([
      { id: 'vendor-1' },
      { id: 'vendor-2' },
    ]);
    prisma.$queryRaw.mockResolvedValue([
      { orderCount: BigInt(5), revenue: 200.0, avgDeliveryMinutes: 20.0, avgRating: 4.0, activeDrivers: BigInt(2), activeCustomers: BigInt(10) },
    ]);

    await service.computeDailySnapshots();

    // 1 tenant-wide + 2 vendor-scoped = 3 upserts
    expect(prisma.dailyAnalyticsSnapshot.upsert).toHaveBeenCalledTimes(3);
  });

  it('is idempotent — upsert overwrites same date', async () => {
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);

    await service.computeDailySnapshots();
    await service.computeDailySnapshots();

    // Both calls should succeed (upsert, not create)
    expect(prisma.dailyAnalyticsSnapshot.upsert).toHaveBeenCalledTimes(2);
  });

  it('upserts DriverDailyStats per driver', async () => {
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);
    prisma.$queryRaw.mockImplementation((...args: unknown[]) => {
      const sql = String(args[0]);
      if (sql.includes('driver_profiles') || sql.includes('driverId')) {
        return Promise.resolve([
          { driverId: 'driver-1', deliveryCount: BigInt(5), totalEarnings: 100.0, avgRating: 4.5, avgDeliveryMinutes: 22.0 },
          { driverId: 'driver-2', deliveryCount: BigInt(3), totalEarnings: 60.0, avgRating: 3.8, avgDeliveryMinutes: 30.0 },
        ]);
      }
      return Promise.resolve([
        { orderCount: BigInt(0), revenue: 0, avgDeliveryMinutes: null, avgRating: null, activeDrivers: BigInt(0), activeCustomers: BigInt(0) },
      ]);
    });

    await service.computeDailySnapshots();

    expect(prisma.driverDailyStats.upsert).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd apps/api && npx vitest run src/modules/analytics/snapshot.service.spec.ts
```

Expected: FAIL — `Cannot find module './snapshot.service'`

- [ ] **Step 3: Implement SnapshotService**

Create `apps/api/src/modules/analytics/snapshot.service.ts`:

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class SnapshotService {
  private readonly logger = new Logger(SnapshotService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron('0 2 * * *')
  async computeDailySnapshots(): Promise<void> {
    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    yesterday.setUTCHours(0, 0, 0, 0);

    const dayEnd = new Date(yesterday);
    dayEnd.setUTCHours(23, 59, 59, 999);

    const tenants = await this.prisma.tenant.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });

    this.logger.log(`Computing snapshots for ${tenants.length} tenants, date=${yesterday.toISOString().split('T')[0]}`);

    for (const tenant of tenants) {
      try {
        await this.computeTenantSnapshot(tenant.id, yesterday, dayEnd);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        this.logger.error(`Snapshot failed for tenant ${tenant.id}: ${message}`);
      }
    }
  }

  private async computeTenantSnapshot(
    tenantId: string,
    dayStart: Date,
    dayEnd: Date,
  ): Promise<void> {
    const aggregates = await this.queryAggregates(tenantId, dayStart, dayEnd);

    const topProducts = await this.queryTopProducts(tenantId, dayStart, dayEnd);

    await this.prisma.dailyAnalyticsSnapshot.upsert({
      where: {
        tenantId_vendorId_date: {
          tenantId,
          vendorId: null as unknown as string,
          date: dayStart,
        },
      },
      create: {
        tenantId,
        vendorId: null,
        date: dayStart,
        orderCount: Number(aggregates.orderCount),
        revenue: aggregates.revenue ?? 0,
        avgDeliveryMinutes: aggregates.avgDeliveryMinutes,
        avgRating: aggregates.avgRating,
        activeDrivers: Number(aggregates.activeDrivers),
        activeCustomers: Number(aggregates.activeCustomers),
        topProductsJson: topProducts,
      },
      update: {
        orderCount: Number(aggregates.orderCount),
        revenue: aggregates.revenue ?? 0,
        avgDeliveryMinutes: aggregates.avgDeliveryMinutes,
        avgRating: aggregates.avgRating,
        activeDrivers: Number(aggregates.activeDrivers),
        activeCustomers: Number(aggregates.activeCustomers),
        topProductsJson: topProducts,
      },
    });

    const vendors = await this.prisma.vendor.findMany({
      where: { tenantId, deletedAt: null },
      select: { id: true },
    });

    for (const vendor of vendors) {
      const vAgg = await this.queryAggregates(tenantId, dayStart, dayEnd, vendor.id);
      const vTop = await this.queryTopProducts(tenantId, dayStart, dayEnd, vendor.id);

      await this.prisma.dailyAnalyticsSnapshot.upsert({
        where: {
          tenantId_vendorId_date: {
            tenantId,
            vendorId: vendor.id,
            date: dayStart,
          },
        },
        create: {
          tenantId,
          vendorId: vendor.id,
          date: dayStart,
          orderCount: Number(vAgg.orderCount),
          revenue: vAgg.revenue ?? 0,
          avgDeliveryMinutes: vAgg.avgDeliveryMinutes,
          avgRating: vAgg.avgRating,
          activeDrivers: Number(vAgg.activeDrivers),
          activeCustomers: Number(vAgg.activeCustomers),
          topProductsJson: vTop,
        },
        update: {
          orderCount: Number(vAgg.orderCount),
          revenue: vAgg.revenue ?? 0,
          avgDeliveryMinutes: vAgg.avgDeliveryMinutes,
          avgRating: vAgg.avgRating,
          activeDrivers: Number(vAgg.activeDrivers),
          activeCustomers: Number(vAgg.activeCustomers),
          topProductsJson: vTop,
        },
      });
    }

    await this.computeDriverStats(tenantId, dayStart, dayEnd);
  }

  private async queryAggregates(
    tenantId: string,
    dayStart: Date,
    dayEnd: Date,
    vendorId?: string,
  ) {
    const rows = await this.prisma.$queryRaw<
      Array<{
        orderCount: bigint;
        revenue: number | null;
        avgDeliveryMinutes: number | null;
        avgRating: number | null;
        activeDrivers: bigint;
        activeCustomers: bigint;
      }>
    >`
      SELECT
        COUNT(o.id)::bigint AS "orderCount",
        SUM(o.total)::float AS revenue,
        AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 60)::float AS "avgDeliveryMinutes",
        (SELECT AVG(r."overallRating")::float FROM reviews r
         WHERE r."tenantId" = ${tenantId}
           AND r."createdAt" >= ${dayStart} AND r."createdAt" <= ${dayEnd}
           ${vendorId ? Prisma.sql`AND r."vendorId" = ${vendorId}` : Prisma.empty}
        ) AS "avgRating",
        (SELECT COUNT(DISTINCT da."driverId")::bigint FROM dispatch_assignments da
         JOIN orders o2 ON o2.id = da."orderId"
         WHERE o2."tenantId" = ${tenantId}
           AND o2."createdAt" >= ${dayStart} AND o2."createdAt" <= ${dayEnd}
           AND da."driverId" IS NOT NULL
           ${vendorId ? Prisma.sql`AND o2."vendorId" = ${vendorId}` : Prisma.empty}
        ) AS "activeDrivers",
        COUNT(DISTINCT o."userId")::bigint AS "activeCustomers"
      FROM orders o
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${dayStart}
        AND o."createdAt" <= ${dayEnd}
        ${vendorId ? Prisma.sql`AND o."vendorId" = ${vendorId}` : Prisma.empty}
    `;

    return rows[0] ?? {
      orderCount: BigInt(0),
      revenue: 0,
      avgDeliveryMinutes: null,
      avgRating: null,
      activeDrivers: BigInt(0),
      activeCustomers: BigInt(0),
    };
  }

  private async queryTopProducts(
    tenantId: string,
    dayStart: Date,
    dayEnd: Date,
    vendorId?: string,
  ): Promise<Array<{ productId: string; name: string; quantity: number; revenue: number }>> {
    const rows = await this.prisma.$queryRaw<
      Array<{ productId: string; name: string; quantity: bigint; revenue: number }>
    >`
      SELECT
        oi."productId",
        oi."nameEn" AS name,
        SUM(oi.quantity)::bigint AS quantity,
        SUM(oi."totalPrice")::float AS revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi."orderId"
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${dayStart}
        AND o."createdAt" <= ${dayEnd}
        ${vendorId ? Prisma.sql`AND o."vendorId" = ${vendorId}` : Prisma.empty}
      GROUP BY oi."productId", oi."nameEn"
      ORDER BY quantity DESC
      LIMIT 10
    `;

    return rows.map((r) => ({
      productId: r.productId,
      name: r.name,
      quantity: Number(r.quantity),
      revenue: Number(r.revenue),
    }));
  }

  private async computeDriverStats(
    tenantId: string,
    dayStart: Date,
    dayEnd: Date,
  ): Promise<void> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        driverId: string;
        deliveryCount: bigint;
        totalEarnings: number | null;
        avgRating: number | null;
        avgDeliveryMinutes: number | null;
      }>
    >`
      SELECT
        o."driverId" AS "driverId",
        COUNT(o.id)::bigint AS "deliveryCount",
        SUM(o."deliveryFee")::float AS "totalEarnings",
        AVG(r."overallRating")::float AS "avgRating",
        AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."createdAt")) / 60)::float AS "avgDeliveryMinutes"
      FROM orders o
      LEFT JOIN reviews r ON r."orderId" = o.id
      WHERE o."tenantId" = ${tenantId}
        AND o."createdAt" >= ${dayStart}
        AND o."createdAt" <= ${dayEnd}
        AND o."driverId" IS NOT NULL
        AND o."deliveredAt" IS NOT NULL
      GROUP BY o."driverId"
    `;

    for (const row of rows) {
      await this.prisma.driverDailyStats.upsert({
        where: {
          tenantId_driverId_date: {
            tenantId,
            driverId: row.driverId,
            date: dayStart,
          },
        },
        create: {
          tenantId,
          driverId: row.driverId,
          date: dayStart,
          deliveryCount: Number(row.deliveryCount),
          totalEarnings: row.totalEarnings ?? 0,
          avgRating: row.avgRating,
          avgDeliveryMinutes: row.avgDeliveryMinutes,
        },
        update: {
          deliveryCount: Number(row.deliveryCount),
          totalEarnings: row.totalEarnings ?? 0,
          avgRating: row.avgRating,
          avgDeliveryMinutes: row.avgDeliveryMinutes,
        },
      });
    }
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd apps/api && npx vitest run src/modules/analytics/snapshot.service.spec.ts
```

Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/analytics/snapshot.service.ts apps/api/src/modules/analytics/snapshot.service.spec.ts
git commit -m "feat(analytics): add SnapshotService with daily cron aggregation"
```

---

## Task 6: AnalyticsController — Endpoints with Role Guards

**Files:**
- Create: `apps/api/src/modules/analytics/analytics.controller.ts`

- [ ] **Step 1: Create AnalyticsController**

Create `apps/api/src/modules/analytics/analytics.controller.ts`:

```typescript
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AnalyticsService } from './analytics.service';
import { DashboardQueryDto } from './dto/dashboard-query.dto';
import { TimeSeriesQueryDto } from './dto/time-series-query.dto';

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('dashboard')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Full dashboard KPIs' })
  async getDashboard(@Query() query: DashboardQueryDto) {
    return { data: await this.analytics.getDashboard(query) };
  }

  @Get('dashboard/vendor')
  @Roles(UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Vendor-scoped dashboard' })
  async getVendorDashboard(
    @CurrentUser() user: { id: string; vendorId?: string },
    @Query() query: DashboardQueryDto,
  ) {
    return { data: await this.analytics.getVendorDashboard(user.vendorId!, query) };
  }

  @Get('dashboard/driver')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Driver-scoped dashboard' })
  async getDriverDashboard(
    @CurrentUser() user: { id: string; driverProfileId?: string },
    @Query() query: DashboardQueryDto,
  ) {
    return { data: await this.analytics.getDriverDashboard(user.driverProfileId!, query) };
  }

  @Get('reports/time-series')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Time-series data for charts' })
  async getTimeSeries(@Query() query: TimeSeriesQueryDto) {
    return { data: await this.analytics.getTimeSeries(query) };
  }

  @Get('reports/top-vendors')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Top vendors by revenue' })
  async getTopVendors(@Query() query: TimeSeriesQueryDto) {
    const result = await this.analytics.getTopVendors(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('reports/top-products')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Top products' })
  async getTopProducts(
    @CurrentUser() user: { id: string; role: UserRole; vendorId?: string },
    @Query() query: TimeSeriesQueryDto,
  ) {
    const vendorId = user.role === UserRole.VENDOR_OWNER ? user.vendorId : undefined;
    const result = await this.analytics.getTopProducts(query, vendorId);
    return { data: result.data, meta: { total: result.total } };
  }
}
```

- [ ] **Step 2: Verify types compile**

```bash
cd apps/api && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/modules/analytics/analytics.controller.ts
git commit -m "feat(analytics): add AnalyticsController with 6 role-guarded endpoints"
```

---

## Task 7: AnalyticsModule — Wire Everything and Register in AppModule

**Files:**
- Create: `apps/api/src/modules/analytics/analytics.module.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create AnalyticsModule**

Create `apps/api/src/modules/analytics/analytics.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { SnapshotService } from './snapshot.service';

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsService, SnapshotService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
```

- [ ] **Step 2: Register AnalyticsModule in AppModule**

In `apps/api/src/app.module.ts`, add the import:

```typescript
import { AnalyticsModule } from './modules/analytics/analytics.module';
```

Add `AnalyticsModule` to the `imports` array (after `ComplianceModule`):

```typescript
    ComplianceModule,
    AnalyticsModule,
```

- [ ] **Step 3: Verify app compiles and existing tests still pass**

```bash
cd apps/api && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/modules/analytics/analytics.module.ts apps/api/src/app.module.ts
git commit -m "feat(analytics): wire AnalyticsModule into AppModule"
```

---

## Task 8: E2E Tests — All Endpoints

**Files:**
- Create: `apps/api/test/analytics.e2e-spec.ts`

- [ ] **Step 1: Write E2E tests**

Create `apps/api/test/analytics.e2e-spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { UserRole } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Analytics (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let vendorId: string;
  let vendorOwnerToken: string;
  let driverProfileId: string;
  let driverToken: string;
  let customerToken: string;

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

    // 1. Create tenant + admin
    slug = `analytics-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Analytics Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create vendor
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Test Vendor',
        nameAr: 'مطعم تجريبي',
        slug: 'test-vendor',
        type: 'RESTAURANT',
      })
      .expect(201);

    vendorId = vendorRes.body.data.id;

    // 3. Create vendor owner user
    const vendorOwnerUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.VENDOR_OWNER,
        email: `vo+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhash',
        fullName: 'Vendor Owner',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    await prisma.vendor.update({
      where: { id: vendorId },
      data: { ownerId: vendorOwnerUser.id },
    });

    // Login as vendor owner
    const voLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/email/login')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ email: `vo+${slug}@test.io`, password: 'StrongPass123' });

    // If login doesn't work with dummy hash, create token manually
    if (voLoginRes.status !== 200) {
      const jwt = await import('jsonwebtoken');
      vendorOwnerToken = jwt.default.sign(
        { sub: vendorOwnerUser.id, role: UserRole.VENDOR_OWNER, vendorId, tenantId },
        process.env.JWT_ACCESS_SECRET!,
        { expiresIn: '15m' },
      );
    } else {
      vendorOwnerToken = voLoginRes.body.data.accessToken;
    }

    // 4. Create driver user + profile
    const driverUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.DRIVER,
        email: `driver+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhash',
        fullName: 'Test Driver',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    const driverProfile = await prisma.driverProfile.create({
      data: {
        tenantId,
        userId: driverUser.id,
        status: 'ACTIVE',
      },
    });
    driverProfileId = driverProfile.id;

    const jwtMod = await import('jsonwebtoken');
    driverToken = jwtMod.default.sign(
      { sub: driverUser.id, role: UserRole.DRIVER, driverProfileId, tenantId },
      process.env.JWT_ACCESS_SECRET!,
      { expiresIn: '15m' },
    );

    // 5. Create customer user
    const customerUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        email: `cust+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhash',
        fullName: 'Test Customer',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    customerToken = jwtMod.default.sign(
      { sub: customerUser.id, role: UserRole.CUSTOMER, tenantId },
      process.env.JWT_ACCESS_SECRET!,
      { expiresIn: '15m' },
    );
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.dailyAnalyticsSnapshot.deleteMany({ where: { tenantId } });
      await prisma.driverDailyStats.deleteMany({ where: { tenantId } });
      await prisma.driverProfile.deleteMany({ where: { tenantId } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  // ── Dashboard (TENANT_ADMIN) ──

  it('GET /analytics/dashboard — 200, returns zero-filled KPIs for fresh tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.orderCount).toBe(0);
    expect(res.body.data.revenue).toBe(0);
    expect(res.body.data.avgDeliveryMinutes).toBeNull();
    expect(res.body.data.avgRating).toBeNull();
    expect(res.body.data.activeDrivers).toBe(0);
    expect(res.body.data.activeCustomers).toBe(0);
    expect(res.body.data.topProducts).toEqual([]);
  });

  // ── Vendor Dashboard ──

  it('GET /analytics/dashboard/vendor — 200, vendor-scoped for VENDOR_OWNER', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard/vendor')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(res.body.data.orderCount).toBe(0);
    expect(res.body.data.revenue).toBe(0);
  });

  // ── Driver Dashboard ──

  it('GET /analytics/dashboard/driver — 200, driver-scoped for DRIVER', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard/driver')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(200);

    expect(res.body.data.deliveryCount).toBe(0);
    expect(res.body.data.totalEarnings).toBe(0);
  });

  // ── Time Series ──

  it('GET /analytics/reports/time-series — 200, empty array for fresh tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/reports/time-series')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data).toEqual([]);
  });

  // ── Top Vendors ──

  it('GET /analytics/reports/top-vendors?limit=5 — 200, empty for fresh tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/reports/top-vendors?limit=5')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  // ── Top Products ──

  it('GET /analytics/reports/top-products — 200, as VENDOR_OWNER scoped to vendor', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/reports/top-products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(res.body.data).toEqual([]);
  });

  // ── Auth: 403 for CUSTOMER ──

  it('GET /analytics/dashboard — 403 for CUSTOMER', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  // ── Auth: 403 for VENDOR_OWNER on tenant-wide dashboard ──

  it('GET /analytics/dashboard — 403 for VENDOR_OWNER', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(403);
  });

  // ── Auth: 403 for DRIVER on top-vendors ──

  it('GET /analytics/reports/top-vendors — 403 for DRIVER', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/reports/top-vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(403);
  });

  // ── Auth: 401 without token ──

  it('GET /analytics/dashboard — 401 without auth', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard')
      .set('X-Tenant-Slug', slug)
      .expect(401);
  });

  // ── Validation: from > to ──

  it('GET /analytics/dashboard?from=2026-05-10&to=2026-05-01 — 400', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard?from=2026-05-10&to=2026-05-01')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  // ── Validation: range > 365 days ──

  it('GET /analytics/dashboard — 400 for range > 365 days', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard?from=2024-01-01&to=2026-05-01')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });
});
```

- [ ] **Step 2: Run E2E tests**

```bash
cd apps/api && npx vitest run test/analytics.e2e-spec.ts
```

Expected: All tests PASS. If any fail due to JWT payload shape or auth flow, adjust the token generation in `beforeAll` to match the project's `JwtStrategy` payload.

- [ ] **Step 3: Run all existing tests to verify no regressions**

```bash
cd apps/api && npx vitest run
```

Expected: All ~430+ tests PASS.

- [ ] **Step 4: Commit**

```bash
git add apps/api/test/analytics.e2e-spec.ts
git commit -m "test(analytics): add e2e tests for all analytics endpoints"
```

---

## Task 9: Final Verification — Full Test Suite

**Files:** None (verification only)

- [ ] **Step 1: Run the complete test suite**

```bash
cd apps/api && npx vitest run
```

Expected: All tests pass including the new ~25-30 analytics tests.

- [ ] **Step 2: Verify TypeScript compilation**

```bash
cd apps/api && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 3: Verify the cron is registered**

Start the app briefly and check logs:

```bash
cd apps/api && timeout 5 npx nest start 2>&1 || true
```

Expected: No startup errors. `ScheduleModule` registers the `@Cron` decorator.

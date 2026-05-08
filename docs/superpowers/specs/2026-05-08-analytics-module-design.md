# Analytics Module — Design Spec

**Date:** 2026-05-08
**Phase:** 7 (Compliance, Analytics, Support, Marketing)
**Sub-project:** Analytics
**Approach:** Snapshot + Cron (Approach A) — daily pre-computed snapshots with hybrid live/snapshot query strategy

---

## Overview

Add an Analytics module to the Delivary platform providing dashboard KPIs, time-series reports, and ranking reports. Data is pre-aggregated nightly into snapshot tables, with a hybrid query strategy: live Prisma queries for recent data (<=30 days), pre-computed snapshots for historical data (>30 days).

---

## 1. Prisma Schema Additions

### 1.1 DailyAnalyticsSnapshot

One row per tenant per vendor per day. Rows with `vendorId: null` represent tenant-wide aggregates.

```prisma
model DailyAnalyticsSnapshot {
  id                  String   @id @default(cuid())
  tenantId            String
  vendorId            String?
  date                DateTime
  orderCount          Int
  revenue             Decimal
  avgDeliveryMinutes  Float?
  avgRating           Float?
  activeDrivers       Int
  activeCustomers     Int
  topProductsJson     Json
  createdAt           DateTime @default(now())

  @@unique([tenantId, vendorId, date])
  @@index([tenantId, date])
}
```

### 1.2 DriverDailyStats

One row per driver per day.

```prisma
model DriverDailyStats {
  id                  String   @id @default(cuid())
  tenantId            String
  driverId            String
  date                DateTime
  deliveryCount       Int
  totalEarnings       Decimal
  avgRating           Float?
  avgDeliveryMinutes  Float?

  @@unique([tenantId, driverId, date])
  @@index([tenantId, date])
}
```

**Notes:**
- `date` is always stored as UTC midnight (`2026-05-07T00:00:00Z`).
- `topProductsJson` contains top 10 products as `[{ productId, name, quantity, revenue }]`.
- `vendorId: null` rows are tenant-wide rollups.

---

## 2. Module Structure

```
src/modules/analytics/
├── analytics.module.ts
├── analytics.controller.ts
├── analytics.service.ts           # Orchestrates live vs snapshot queries
├── snapshot.service.ts            # Cron job + snapshot computation
├── dto/
│   ├── dashboard-query.dto.ts
│   ├── dashboard-response.dto.ts
│   ├── time-series-query.dto.ts
│   └── time-series-response.dto.ts
```

---

## 3. Endpoints

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/analytics/dashboard` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Full dashboard KPIs |
| GET | `/analytics/dashboard/vendor` | VENDOR_OWNER | Vendor-scoped dashboard |
| GET | `/analytics/dashboard/driver` | DRIVER | Driver-scoped dashboard |
| GET | `/analytics/reports/time-series` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Time-series data for charts |
| GET | `/analytics/reports/top-vendors` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Top N vendors by revenue |
| GET | `/analytics/reports/top-products` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN, VENDOR_OWNER | Top N products |

### 3.1 Role Scoping

- **TENANT_ADMIN / PLATFORM_SUPER_ADMIN:** sees all data within the tenant.
- **VENDOR_OWNER:** auto-scoped to their `vendorId`. Cannot access tenant-wide endpoints.
- **DRIVER:** auto-scoped to their `driverProfileId`. Can only access `/analytics/dashboard/driver`.
- **CUSTOMER:** no access to any analytics endpoint (403).

### 3.2 Query Parameters

All dashboard and report endpoints accept:
- `from` (date string, optional) — start of date range, UTC. Default: 30 days ago.
- `to` (date string, optional) — end of date range, UTC. Default: today.

Ranking endpoints additionally accept:
- `limit` (integer, optional) — number of results. Default: 10. Max: 50.

### 3.3 Response Format

Follows existing `TransformInterceptor` pattern:
- Dashboard: `{ data: { orderCount, revenue, avgDeliveryMinutes, avgRating, activeDrivers, activeCustomers, topProducts } }`
- Time-series: `{ data: [{ date, orderCount, revenue, avgDeliveryMinutes, avgRating }] }`
- Rankings: `{ data: [{ id, name, revenue, orderCount }], meta: { total } }`

---

## 4. Cron Job — SnapshotService

`SnapshotService.computeDailySnapshots()` runs daily at **02:00 UTC** via `@Cron('0 2 * * *')`.

### 4.1 Process

1. Query all active tenants.
2. For each tenant (sequentially):
   a. Aggregate yesterday's orders → `orderCount`, `revenue` (sum of order totals).
   b. Aggregate delivery times → `avgDeliveryMinutes` (mean of completed deliveries).
   c. Aggregate reviews → `avgRating` (mean of ratings created yesterday).
   d. Count distinct drivers with deliveries → `activeDrivers`.
   e. Count distinct customers with orders → `activeCustomers`.
   f. Aggregate top 10 products by quantity → `topProductsJson`.
   g. Upsert tenant-wide row (`vendorId: null`).
   h. Repeat (a)-(g) per vendor → upsert vendor-scoped rows.
   i. Per driver: upsert `DriverDailyStats` row.
3. If any tenant fails, log the error and continue to the next tenant.

### 4.2 Idempotency

Uses `upsert` on the `@@unique` constraint. Re-running for the same date overwrites with identical data. Safe to re-trigger manually.

---

## 5. Aggregation Strategy — Hybrid

- **Recent data (<=30 days):** live Prisma `groupBy` / `aggregate` queries against source tables (orders, reviews, deliveries). Always fresh.
- **Historical data (>30 days):** reads from `DailyAnalyticsSnapshot` / `DriverDailyStats` tables. Fast, pre-computed.
- **Mixed ranges:** if a query spans both, the service splits the range at the 30-day boundary, runs both strategies, and merges results.

This means the dashboard always works even if no snapshots exist yet (new tenants, first 30 days) — it falls back to live queries.

---

## 6. Error Handling & Edge Cases

### 6.1 Empty Data / New Tenants

All dashboard endpoints return **zero-filled defaults** when no data exists:
- `orderCount: 0`, `revenue: 0.00`, `avgDeliveryMinutes: null`, `avgRating: null`
- `activeDrivers: 0`, `activeCustomers: 0`, `topProducts: []`
- No 404s. A new tenant sees a valid dashboard with zeros.

Time-series endpoints return `[]` for date ranges with no snapshots. The frontend handles "no data yet" rendering.

### 6.2 Vendor/Driver Not Found

If a `VENDOR_OWNER`'s vendorId or a `DRIVER`'s driverProfileId has no analytics rows, return zero-filled defaults. No errors for newly onboarded users.

### 6.3 Date Range Validation

- `from` must be <= `to`. Violation → `400 Bad Request`.
- Maximum range: **365 days**. Exceeded → `400 Bad Request` with message.
- Default range (no params): last 30 days.

### 6.4 Cron Failure Resilience

- Per-tenant failure isolation: one tenant's error doesn't block others.
- Idempotent upserts: re-running is safe.
- No retry mechanism in v1. Missing snapshots are covered by live query fallback — users never see gaps, just slightly slower responses.

### 6.5 Timezone Handling

- All snapshot `date` fields stored as **UTC midnight**.
- Query `from`/`to` parameters interpreted as **UTC dates** (date-only strings).
- No server-side timezone conversion. Frontend localizes display.

### 6.6 Concurrency

- Upsert on unique constraint = last-write-wins with identical data. No locking needed.
- Live queries use standard Prisma read transactions. No special isolation for analytics reads.

---

## 7. Testing Strategy

### 7.1 Unit Tests — `analytics.service.spec.ts`

Mock `PrismaService` with controlled data. ~10-12 tests:
- `getDashboard()` — correct KPIs with snapshots, zero-filled defaults with no data, date range boundaries
- `getVendorDashboard()` — scoped to vendorId, zero-fills for new vendors
- `getDriverDashboard()` — scoped to driverProfileId, zero-fills for new drivers
- `getTimeSeries()` — ordered daily array, empty `[]` for empty ranges
- `getTopVendors()` / `getTopProducts()` — sorted by revenue, respects `limit`
- Date validation: `from > to` throws `BadRequestException`, range > 365 days throws `BadRequestException`

### 7.2 Unit Tests — `snapshot.service.spec.ts`

Mock `PrismaService` with known source data. ~6-8 tests:
- Computed aggregates match expected values (orderCount, revenue, avg delivery time, avg rating)
- `topProductsJson` contains top 10 sorted by quantity
- Upsert called with correct unique key (`tenantId + vendorId + date`)
- Per-tenant failure isolation: one tenant throws, others still processed
- Idempotency: calling twice for same date produces same result

### 7.3 E2E Tests — `analytics.e2e-spec.ts`

Seed test tenant with vendors, orders, drivers, reviews. ~10-12 tests:
- `GET /analytics/dashboard` as TENANT_ADMIN → 200, correct shape
- `GET /analytics/dashboard/vendor` as VENDOR_OWNER → 200, scoped
- `GET /analytics/dashboard/driver` as DRIVER → 200, scoped
- `GET /analytics/reports/time-series` → 200, array of data points
- `GET /analytics/reports/top-vendors?limit=5` → 200, sorted descending
- `GET /analytics/reports/top-products` as VENDOR_OWNER → 200, vendor-scoped
- CUSTOMER on any analytics endpoint → 403
- VENDOR_OWNER on tenant-wide dashboard → 403
- DRIVER on top-vendors → 403
- No token → 401
- `from` after `to` → 400
- Range > 365 days → 400
- Fresh tenant, zero orders → zero-filled responses, no 500s

### 7.4 Cron Testing

The `@Cron()` decorator is NestJS scheduling — trusted framework behavior. We test `SnapshotService.computeDailySnapshots()` via unit tests, not the scheduling trigger.

**Estimated total: ~25-30 tests.**

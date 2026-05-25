# Resume Prompt — Phase 7: Analytics Module

Paste everything below the line into a new Claude Code session.

---

## Context

I'm building a **Delivary platform** — a multi-tenant food delivery system. NestJS 11 modular monolith, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest for testing.

**Phase 7** has 4 sub-projects: Compliance (DONE), Analytics (IN PROGRESS), Support, Marketing.

### Existing Patterns
- Module pattern: `controller → service → dto`, each module in `src/modules/<name>/`
- Multi-tenancy via `TenantContextService` (nestjs-cls / AsyncLocalStorage)
- Auth: `JwtAuthGuard` + `RolesGuard` + `@Roles()` decorator + `@CurrentUser()` param decorator
- `TransformInterceptor` wraps all responses in `{ data: ... }`, paginated: `{ data: [...], meta: { total } }`
- DTOs: class-validator + class-transformer + @nestjs/swagger
- Fire-and-forget audit logging via `PrismaService.logAudit(entityType, action, entityId)`
- Each service method calls `requireTenant()` guard for tenant scoping
- **CRITICAL**: Prisma 6 removed `$use` middleware. `$extends` returns new client incompatible with `extends PrismaClient` DI pattern. We use explicit `logAudit()` calls instead.
- Roles enum: `PLATFORM_SUPER_ADMIN`, `TENANT_ADMIN`, `VENDOR_OWNER`, `DRIVER`, `CUSTOMER`

### What's Already Built (30+ models in schema)
20 original modules (vendors, catalog, customers, cart, orders, drivers, dispatch, realtime, payments, wallet, promotions, reviews, notifications, search, addresses, favorites, auth, users, health, tenants) + Compliance module (audit logs, GDPR data export/deletion, consent tracking). 430 tests passing.

---

## Analytics Module — Design In Progress

I'm using the **superpowers:brainstorming** skill. Clarifying questions are done. Approaches were proposed and **Approach A (Snapshot + Cron)** was chosen. Two design sections have been approved:

### Approved Design Section 1: Schema

Two new Prisma models:

**`DailyAnalyticsSnapshot`** — one row per tenant per vendor per day:
- id (cuid), tenantId (String), vendorId (String?, null = tenant-wide), date (DateTime)
- orderCount (Int), revenue (Decimal), avgDeliveryMinutes (Float?), avgRating (Float?)
- activeDrivers (Int), activeCustomers (Int), topProductsJson (Json — top 10 products)
- createdAt (DateTime)
- `@@unique([tenantId, vendorId, date])`

**`DriverDailyStats`** — one row per driver per day:
- id (cuid), tenantId (String), driverId (String), date (DateTime)
- deliveryCount (Int), totalEarnings (Decimal), avgRating (Float?), avgDeliveryMinutes (Float?)
- `@@unique([tenantId, driverId, date])`

### Approved Design Section 2: Module Structure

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

**Endpoints:**
| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/analytics/dashboard` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Full dashboard KPIs |
| GET | `/analytics/dashboard/vendor` | VENDOR_OWNER | Vendor-scoped dashboard |
| GET | `/analytics/dashboard/driver` | DRIVER | Driver-scoped dashboard |
| GET | `/analytics/reports/time-series` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Time-series for charts |
| GET | `/analytics/reports/top-vendors` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Top N vendors by revenue |
| GET | `/analytics/reports/top-products` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN, VENDOR_OWNER | Top N products |

**Role scoping:**
- TENANT_ADMIN / PLATFORM_SUPER_ADMIN: sees all tenant data
- VENDOR_OWNER: auto-scoped to their vendorId
- DRIVER: auto-scoped to their driverProfileId

**Cron:** `SnapshotService` runs daily at 02:00, computes yesterday's aggregates per tenant, upserts snapshots atomically.

**Aggregation strategy:** Hybrid — live Prisma queries for recent ≤30 days, pre-computed snapshots for historical >30 days.

### What's Next in the Brainstorming Flow

Continue from **design section 3** — remaining sections to present and get approval:
- Error handling & edge cases (empty data, new tenants with no history)
- Testing strategy (unit tests for service, e2e for endpoints, cron job testing)

Then: write spec doc → self-review → user review → invoke `superpowers:writing-plans` → implement via `superpowers:subagent-driven-development`.

**Use `/superpowers:brainstorming` to continue** — pick up at presenting remaining design sections. DO NOT re-ask clarifying questions or re-propose approaches. Schema and module structure are already approved.

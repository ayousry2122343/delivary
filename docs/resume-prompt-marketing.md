# Resume Prompt — Phase 7: Marketing Module

Paste everything below the line into a new Claude Code session.

---

## Context

I'm building a **Delivary platform** — a multi-tenant food delivery system. NestJS 11 modular monolith, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest for testing.

**Phase 7** has 4 sub-projects: Compliance (DONE), Analytics (DONE), Support (DONE), **Marketing (NEXT)**.

### Existing Patterns
- Module pattern: `controller → service → dto`, each module in `src/modules/<name>/`
- Multi-tenancy via `TenantContextService` (nestjs-cls / AsyncLocalStorage)
- Auth: `JwtAuthGuard` + `RolesGuard` + `@Roles()` decorator + `@CurrentUser()` param decorator
- JWT payload: `{ sub, tenantId, role, clientApp }` — `AuthUser` interface: `{ id, tenantId, role, clientApp }`
- **CRITICAL**: JWT does NOT contain vendorId or driverProfileId. Look these up from DB when needed (vendor via `ownerId`, driver via `userId`).
- `TransformInterceptor` wraps all responses in `{ data: ... }`, paginated: `{ data: [...], meta: { total } }`
- DTOs: class-validator + class-transformer + @nestjs/swagger
- Fire-and-forget audit logging via `PrismaService.logAudit(entityType, action, entityId)`
- Each service method calls `requireTenant()` guard for tenant scoping
- **CRITICAL**: Prisma 6 removed `$use` middleware. `$extends` returns new client incompatible with `extends PrismaClient` DI pattern. We use explicit `logAudit()` calls instead.
- Roles enum: `PLATFORM_SUPER_ADMIN`, `TENANT_ADMIN`, `VENDOR_OWNER`, `DRIVER`, `CUSTOMER`
- Raw SQL: Use `Prisma.$queryRaw` with tagged template literals (safe from SQL injection), `Prisma.sql` / `Prisma.empty` for conditional filters
- `@nestjs/schedule` is installed and `ScheduleModule.forRoot()` registered in AppModule (available for cron jobs)

### What's Already Built

**24 modules** across ~183 source files, 50 Prisma models, 483 tests (72 test files), all passing:

| # | Module | Description |
|---|--------|-------------|
| 1 | Health | DB health check |
| 2 | Auth | Phone OTP, email/password, JWT refresh/rotation, logout, devices, OAuth stubs |
| 3 | Tenants | Resolver middleware, CLS context, tenant-aware Prisma, RLS, self-management |
| 4 | SaaS | Signup with 30-day trial, plan catalog |
| 5 | Admin | Super-admin tenant management, zone CRUD |
| 6 | Geography | Countries, cities, delivery zones with PostGIS polygons, zone-check, Redis geo-cache |
| 7 | Vendors | Vendor CRUD with branches, documents, KYC status, slug generation |
| 8 | Catalog | Categories + products CRUD with variants, modifiers, pricing |
| 9 | Customers | Customer addresses CRUD, vendor favorites |
| 10 | Cart | Add/update/remove items, multi-vendor carts |
| 11 | Orders | Create from cart, state machine (PENDING→DELIVERED), admin override, cancel |
| 12 | Drivers | Profile CRUD, vehicles, documents, admin review, availability, shifts |
| 13 | Dispatch | PostGIS nearest-driver, auto-assign, accept/reject with retry, manual assign |
| 14 | Realtime | Socket.IO gateway, JWT auth, Redis adapter, room-based event routing |
| 15 | Payments | Gateway adapter pattern (Mock/COD), initiate/refund, webhook callback |
| 16 | Wallet | Double-entry bookkeeping, top-up, admin credit/debit, transaction history |
| 17 | Promotions | Coupon codes, validation (date/usage/min-order), apply coupon |
| 18 | Reviews | Customer ratings, vendor reply, admin visibility toggle, vendor stats |
| 19 | Notifications | User notifications, read/unread, admin send/broadcast |
| 20 | Search | Unified vendor+product search, filters, popular/featured |
| 21 | Compliance | Audit log, consent tracking, GDPR data export/deletion requests |
| 22 | Analytics | Dashboard KPIs, vendor/driver dashboards, time-series, top vendors/products, daily cron snapshots |
| 23 | Tickets | Ticket CRUD, assignment, escalation, status transitions, role-based visibility |
| 24 | SupportChat | Message threads on tickets, internal notes, auto-transition |

### Phase 7 Progress
- **Compliance** — DONE (audit logs, consent tracking, GDPR data export/deletion)
- **Analytics** — DONE (6 endpoints, daily cron, hybrid live/snapshot, 12 e2e + 15 unit tests)
- **Support** — DONE (ticket lifecycle, message threads, internal notes, 18 + 8 e2e tests)
- **Marketing** — NOT STARTED (push campaigns, banner management, email templates)

---

## Task: Build the Marketing Module

Use `/superpowers:brainstorming` to design and build the Marketing module (Phase 7, sub-project 4 of 4).

**Expected scope** (from original roadmap):
- Push notification campaigns: create campaign, target audience (all/segment), schedule, send
- Banner management: CRUD for promotional banners (image URL, link, placement, date range)
- Email templates: simple template CRUD for transactional/marketing emails
- Role access: TENANT_ADMIN creates/manages campaigns and banners, PLATFORM_SUPER_ADMIN can create global/cross-tenant campaigns

Follow the full brainstorming → spec → plan → implement flow. Use subagent-driven development for implementation.

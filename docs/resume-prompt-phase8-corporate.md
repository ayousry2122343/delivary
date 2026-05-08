# Resume Prompt — Phase 8 Sub-project 3: Corporate Module

Paste everything below the line into a new Claude Code session.

---

## Context

I'm building a **Delivary platform** — a multi-tenant food delivery SaaS system. NestJS 11 modular monolith, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest for testing.

**Phases 1-7 are complete. Phase 8 sub-projects 1 (Pharmacy) and 2 (QuickCommerce) are complete.** Now building sub-project 3: Corporate.

### Current Status

**Design and planning are COMPLETE. Implementation has NOT started.**

- **Design spec**: `docs/superpowers/specs/2026-05-09-corporate-module-design.md` (approved, committed)
- **Implementation plan**: `docs/superpowers/plans/2026-05-09-corporate-module.md` (10 tasks, committed)
- **All 672 existing tests pass** across 88 test files

### Design Decisions (Locked)

| Decision | Choice |
|----------|--------|
| Auth model | Membership table — no new UserRole enum. CorporateMembership links CUSTOMER users to corporate accounts with role (ADMIN/MEMBER) |
| Billing | Post-paid invoice only (NET-15/30/60). No pre-loaded wallet |
| Spending limits | Hard rejection. No approval workflow |
| Reporting | On-demand aggregation. No cron snapshots |
| Vendor restrictions | ALLOW/DENY list (mutually exclusive per account) |
| Employee linking | Both invite-by-email/phone AND manual link by userId |
| Architecture | Single CorporateModule with 7 domain services |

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
- **CRITICAL**: Use `prisma db push` NOT `prisma migrate dev` (migration drift exists in the DB).
- Roles enum: `PLATFORM_SUPER_ADMIN`, `TENANT_ADMIN`, `SUPPORT_AGENT`, `VENDOR_OWNER`, `VENDOR_STAFF`, `PICKER`, `DRIVER`, `CUSTOMER`
- Raw SQL: Use `Prisma.$queryRaw` with tagged template literals (safe from SQL injection), `Prisma.sql` / `Prisma.empty` for conditional filters
- `@nestjs/schedule` is installed and `ScheduleModule.forRoot()` registered in AppModule (available for cron jobs)
- NotificationsModule is `@Global()` — `NotificationsService` available everywhere without import
- Email adapter pattern: `EMAIL_ADAPTER` Symbol token, `EmailAdapter` interface, `MockEmailAdapter` implementation
- VendorType enum includes: `RESTAURANT`, `GROCERY`, `PHARMACY`, `PARCELS`, `OTHER`
- Geography module has PostGIS support with delivery zones, zone-check
- Dispatch module has PostGIS nearest-driver, auto-assign with 30s offer timeout

### Test Setup Patterns (CRITICAL — different from what you might expect)
- Geography (country/city/zone): Created via Prisma/DeliveryZonesService directly, NOT via HTTP POST endpoints
- Country 'EG' already exists in seeded data — just look it up: `prisma.country.findUniqueOrThrow({ where: { code: 'EG' } })`
- Zone creation: `app.get(DeliveryZonesService).create({ cityId, code, nameEn, nameAr, baseDeliveryFee, polygon: { type: 'Polygon', coordinates: [...] } })`
- OTP flow: `send-otp` returns status **202** with `challengeId`, verify uses `{ challengeId, code }`, code extracted via `extractCode(mockSms.sentMessages[...].body)` where `extractCode` matches `/code is (\d{6})/`
- `countryCode: 'EG'` is passed in send-otp (NOT `purpose: 'LOGIN'`)
- For cron jobs: no tenant context in CLS — use `prisma.notification.create()` directly instead of `NotificationsService.create()`

### What's Already Built

**29 modules** across ~248 source files, 59 Prisma models, 672 tests (88 test files), all passing:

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
| 11 | Orders | Create from cart, state machine (PENDING→DELIVERED), admin override, cancel, **Rx + Express integration** |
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
| 25 | EmailTemplates | Template CRUD, variable substitution, preview, email adapter pattern, sendBulk |
| 26 | Banners | Promotional banner CRUD, active query with date range, reorder |
| 27 | Campaigns | Push/email campaigns, audience targeting, scheduling, cron execution |
| 28 | **Pharmacy** | Prescription upload, pharmacist verification, controlled substance rules, order Rx flow |
| 29 | **QuickCommerce** | Express delivery, dark store inventory, rider pooling, SLA tracking |

---

## Task: Implement Corporate Module (Phase 8, Sub-project 3)

The design spec and implementation plan are already written and committed. **Start directly from implementation.**

### How to Execute

1. Read the implementation plan: `docs/superpowers/plans/2026-05-09-corporate-module.md`
2. Use `/superpowers:subagent-driven-development` (recommended) or `/superpowers:executing-plans` to execute the plan task by task
3. The plan has **10 tasks** in order — follow them sequentially

### Implementation Plan Summary (10 Tasks)

| Task | Description | New Models/Files | Est. Tests |
|------|-------------|-----------------|------------|
| 1 | Schema — 8 new models, 7 enums, 3 relation additions | 8 models | — |
| 2 | DTOs — All corporate data transfer objects | 6 DTO files | — |
| 3 | CorporateAccountsService + module skeleton + controller | 1 service + module + controller + 6 stubs | 8 |
| 4 | CorporateDepartmentsService | Replace stub | 6 |
| 5 | CorporateMembersService (invite, link, accept) | Replace stub | 10 |
| 6 | CorporateVendorRulesService (ALLOW/DENY) | Replace stub | 4 |
| 7 | **CorporateOrdersService + OrdersService integration** | Replace stub + modify Orders | 12 |
| 8 | CorporateInvoicesService (generation, statements) | Replace stub | 6 |
| 9 | CorporateReportsService (spending, CSV) | Replace stub | 5 |
| 10 | Full integration test + progress update | Verification | — |

**Total: ~15 new source files, 7 test files, ~51 new tests**

### What the Corporate Module Delivers

- **Corporate Account Management**: Company accounts with billing info, payment terms, budget caps
- **Departments**: Subdivisions with individual budgets and codes
- **Employee Membership**: Invite by email/phone + manual link, accept-invite auto-matching
- **Spending Controls**: Per-employee daily/weekly/monthly limits, per-order max, department budget, corporate cap — all hard-enforced
- **Vendor Restrictions**: ALLOW/DENY lists (mutually exclusive per account)
- **OrdersService Integration**: Corporate orders validated, tagged, and spending tracked in real-time
- **Invoicing**: Monthly consolidated invoices with department breakdown, payment terms, statements
- **Reporting**: On-demand spending by dept/employee/vendor, budget utilization, top items, CSV export
- **~25 API endpoints** under `/corporate/`

### Key Integration Points
- **Orders module**: Corporate fields in CreateOrderDto, spending validation in createFromCart, reversal on cancel
- **Auth module**: CUSTOMER users with CorporateMembership, corp admin checked at service level (not via RolesGuard)
- **Notifications module**: Budget alerts, invoice reminders (fire-and-forget via global NotificationsService)

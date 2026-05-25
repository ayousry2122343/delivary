# Resume Prompt — Phase 8: Vertical Extensions

Paste everything below the line into a new Claude Code session.

---

## Context

I'm building a **Delivary platform** — a multi-tenant food delivery SaaS system. NestJS 11 modular monolith, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest for testing.

**Phases 1-7 are complete.** Phase 8 adds vertical extensions: Pharmacy, QuickCommerce, Corporate.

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
- Email adapter pattern: `EMAIL_ADAPTER` Symbol token, `EmailAdapter` interface, `MockEmailAdapter` implementation in `src/modules/email-templates/`

### What's Already Built

**27 modules** across ~198 source files, 53 Prisma models, 515 tests (75 test files), all passing:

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
| 25 | EmailTemplates | Template CRUD, variable substitution, preview, email adapter pattern, sendBulk |
| 26 | Banners | Promotional banner CRUD, active query with date range, reorder |
| 27 | Campaigns | Push/email campaigns, audience targeting, scheduling, cron execution |

### Completed Phases
- **Phases 1-6**: Core platform (auth, tenancy, geography, vendors, catalog, customers, cart, orders, drivers, dispatch, realtime, payments, wallet, promotions, reviews, notifications, search)
- **Phase 7**: Compliance (audit logs, consent, GDPR), Analytics (dashboards, cron snapshots), Support (tickets, chat), Marketing (campaigns, banners, email templates)

---

## Task: Build Phase 8 — Vertical Extensions

Phase 8 has 3 sub-projects:

### Sub-project 1: Pharmacy Module
- Prescription upload (image + metadata)
- Pharmacist verification workflow (pending → verified → rejected)
- Controlled substance flagging and rules
- Prescription-required products (link product to prescription requirement)
- Role access: CUSTOMER uploads prescriptions, VENDOR_OWNER/VENDOR_STAFF verifies, TENANT_ADMIN oversees

### Sub-project 2: QuickCommerce Module
- Express delivery mode (< 30 min guarantee)
- Dark store inventory management (stock levels, low-stock alerts)
- Rider pooling / batch assignment for nearby orders
- Express zone configuration (which delivery zones support express)
- Role access: TENANT_ADMIN configures, VENDOR_OWNER manages inventory, DRIVER handles express orders

### Sub-project 3: Corporate Module
- Corporate account management (company profiles)
- Department-based billing (departments within a company)
- Spending limits (per-employee, per-department, per-month)
- Corporate order flow (employee orders charged to department)
- Corporate reporting (spending by department, employee, time period)
- Role access: New CORPORATE_ADMIN role or TENANT_ADMIN manages

Use `/superpowers:brainstorming` to design and build each sub-project. Start with the **Pharmacy module** (sub-project 1 of 3).

Follow the full brainstorming → spec → plan → implement flow. Use subagent-driven development for implementation.

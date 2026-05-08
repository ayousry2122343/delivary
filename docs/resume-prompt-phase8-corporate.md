# Resume Prompt — Phase 8 Sub-project 3: Corporate Module

Paste everything below the line into a new Claude Code session.

---

## Context

I'm building a **Delivary platform** — a multi-tenant food delivery SaaS system. NestJS 11 modular monolith, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest for testing.

**Phases 1-7 are complete. Phase 8 sub-projects 1 (Pharmacy) and 2 (QuickCommerce) are complete.** Now building sub-project 3: Corporate.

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

### Pharmacy Module (Phase 8, Sub-project 1)
- `Prescription` model (standalone, reusable, no expiry) with images
- Verification workflow: PENDING_VERIFICATION → VERIFIED / REJECTED (max 3 resubmissions)
- Products with `prescriptionRequired` and `controlledSubstanceSchedule` fields
- Order creation checks for Rx-required products, requires verified prescription
- Orders start as `PENDING_RX_VERIFICATION`, pharmacist approves → `ACCEPTED`
- Controlled substance audit logging + TENANT_ADMIN reporting
- 23 e2e tests across 3 test files

### QuickCommerce Module (Phase 8, Sub-project 2 — just completed)
- **ExpressConfigService**: Zone/branch express config, PostGIS eligibility check, configurable surcharge
- **InventoryService**: Real-time stock (receive/writeOff/reserve/release/audit), low-stock cron digest at 8 AM daily
- **BatchDispatchService**: Rider pooling (findOrCreateBatch, assignBatch, driverRespondBatch), PostGIS nearest-driver, nearest-neighbor route optimization, stale batch cron every minute
- **ExpressSlaService**: Deadline tracking (setDeadline on ACCEPTED, checkSla on DELIVERED), breach notifications, compliance reports
- **QuickCommerceHooksService**: Facade wiring into OrdersService lifecycle (onExpressOrderCreated, onOrderCancelled, onOrderAccepted, onOrderDelivered)
- Schema: Extended 6 existing models + added InventoryAdjustment, RiderBatch models + AdjustmentType, BatchStatus enums
- ~20 API endpoints under `/quick-commerce/`
- 26 e2e tests across 4 test files

---

## Task: Build Corporate Module (Phase 8, Sub-project 3)

Corporate accounts enable businesses to set up company accounts with department-based billing, employee ordering, spending limits, and usage reporting.

### Requirements

1. **Corporate Account Management**
   - Corporate account CRUD (company name, billing info, contact person)
   - Department management within a corporate account
   - Employee invitations and membership management
   - Account status lifecycle (ACTIVE, SUSPENDED, CLOSED)

2. **Spending Controls**
   - Per-employee spending limits (daily/weekly/monthly)
   - Per-department budget allocation
   - Corporate-level overall budget cap
   - Configurable per-order max amount
   - Real-time budget consumption tracking

3. **Corporate Ordering**
   - Employees can place orders charged to corporate account
   - Orders tagged with department and cost center
   - Approval workflows for orders exceeding thresholds (optional)
   - Restricted vendor lists (allow/deny specific vendors per corporate)

4. **Billing & Invoicing**
   - Monthly consolidated invoicing per corporate account
   - Invoice breakdown by department
   - Payment terms (NET-15, NET-30, etc.)
   - Statement generation (PDF or JSON)

5. **Reporting**
   - Corporate spending dashboard (by department, employee, vendor, time period)
   - Budget utilization reports
   - Most-ordered items/vendors per corporate
   - Export to CSV

6. **Role Access**
   - TENANT_ADMIN: manage all corporate accounts
   - New role concept: CORPORATE_ADMIN (manages their company's account, departments, employees, budgets)
   - CUSTOMER: if linked to a corporate, can order on corporate tab

### Implementation Approach

Use `/superpowers:brainstorming` to design the module. Follow the full brainstorming → spec → plan → implement flow. Use subagent-driven development for implementation.

### Key Integration Points
- **Orders module**: Corporate orders with department tagging, spending limit checks
- **Wallet module**: Corporate wallet for pre-paid accounts, or invoice-based (post-paid)
- **Auth module**: Employee membership linking users to corporate accounts
- **Notifications module**: Budget alerts, invoice reminders
- **Analytics module**: Corporate spending dashboards

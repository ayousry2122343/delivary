# Resume Prompt — Phase 8 Sub-project 2: QuickCommerce Module

Paste everything below the line into a new Claude Code session.

---

## Context

I'm building a **Delivary platform** — a multi-tenant food delivery SaaS system. NestJS 11 modular monolith, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest for testing.

**Phases 1-7 are complete. Phase 8 sub-project 1 (Pharmacy) is complete.** Now building sub-project 2: QuickCommerce.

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

### What's Already Built

**28 modules** across ~238 source files, 57 Prisma models, 538 tests (78 test files), all passing:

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
| 11 | Orders | Create from cart, state machine (PENDING→DELIVERED), admin override, cancel, **Rx integration** |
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

### Pharmacy Module (just completed)
- `Prescription` model (standalone, reusable, no expiry) with images
- Verification workflow: PENDING_VERIFICATION → VERIFIED / REJECTED (max 3 resubmissions)
- Products with `prescriptionRequired` and `controlledSubstanceSchedule` fields
- Order creation checks for Rx-required products, requires verified prescription
- Orders start as `PENDING_RX_VERIFICATION`, pharmacist approves → `ACCEPTED`
- Controlled substance audit logging + TENANT_ADMIN reporting
- 23 e2e tests across 3 test files

---

## Task: Build QuickCommerce Module (Phase 8, Sub-project 2)

QuickCommerce enables express delivery (< 30 minutes) with dark store inventory management and rider pooling.

### Requirements

1. **Express Delivery Mode**
   - Flag on vendor branches: `isExpressEnabled` with `expressDeliveryMins` (default 30)
   - Express orders have a tighter SLA — system tracks if delivery was on-time
   - Express surcharge (configurable per branch)
   - Only branches within express-enabled delivery zones can offer express

2. **Dark Store Inventory Management**
   - Real-time stock levels per product per branch (`DarkStoreInventory` model)
   - Low-stock alerts (configurable threshold per product)
   - Stock reservation on order creation, release on cancellation
   - Inventory adjustment endpoints (receive stock, write-off, audit)
   - Cron job: low-stock notification digest

3. **Rider Pooling / Batch Assignment**
   - Group nearby express orders for the same zone into batches
   - Batch assignment: assign multiple orders to one rider in sequence
   - Optimal route ordering within a batch
   - Batch status tracking (individual order statuses within a batch)
   - Max orders per batch (configurable, default 3)

4. **Express Zone Configuration**
   - Extend `DeliveryZone` with `isExpressEnabled` flag
   - Express-only zone settings: max delivery radius, express fee override
   - TENANT_ADMIN configures which zones support express

5. **Role Access**
   - TENANT_ADMIN: configure express zones, view all inventory, batch reports
   - VENDOR_OWNER: manage dark store inventory, view branch express settings
   - VENDOR_STAFF: stock adjustments (receive, write-off)
   - DRIVER: accept/manage batch assignments
   - CUSTOMER: see express availability, place express orders

### Implementation Approach

Use `/superpowers:brainstorming` to design the module. Follow the full brainstorming → spec → plan → implement flow. Use subagent-driven development for implementation.

### Key Integration Points
- **Geography module**: Extend DeliveryZone for express zone config
- **Vendors module**: Extend VendorBranch for express settings
- **Orders module**: Express order type, SLA tracking
- **Dispatch module**: Batch assignment extends existing auto-assign
- **Catalog module**: Stock levels interact with product availability
- **Notifications module**: Low-stock alerts, batch assignment notifications

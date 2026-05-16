# Resume Prompt — Phase 9: Frontend Implementation

Paste everything below the line into a new Claude Code session.

---

## Context

I'm building a **Delivary platform** — a multi-tenant food delivery SaaS system. NestJS 11 modular monolith, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest for testing.

**All backend phases (1-8) are COMPLETE.** The API is feature-complete with 30 modules, 67 Prisma models, 720 tests across 95 files, all passing.

### What Was Just Completed (Phase 8, Sub-project 3: Corporate Module)

- **8 new Prisma models**, 7 enums added to schema
- **7 domain services**: accounts, departments, members, orders, invoices, reports, vendor-rules
- **25 API endpoints** under `/corporate/`
- **48 e2e tests** across 7 test files
- Hard spending limit enforcement (daily/weekly/monthly per member + dept budget + account cap)
- ALLOW/DENY vendor restrictions (mutually exclusive per account)
- Post-paid invoicing with NET-15/30/60 payment terms
- On-demand spending reports with CSV export

### Current Backend Stats

| Metric | Count |
|--------|-------|
| Modules | 30 |
| Prisma Models | 67 |
| Source Files | ~263 |
| Test Files | 95 |
| Tests | 720 |
| API Endpoints | ~180+ |

### Complete Module List (30)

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
| 11 | Orders | Create from cart, state machine (PENDING→DELIVERED), admin override, cancel, Rx + Express + Corporate integration |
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
| 22 | Analytics | Dashboard KPIs, vendor/driver dashboards, time-series, top vendors/products, daily cron |
| 23 | Tickets | Ticket CRUD, assignment, escalation, status transitions, role-based visibility |
| 24 | SupportChat | Message threads on tickets, internal notes, auto-transition |
| 25 | EmailTemplates | Template CRUD, variable substitution, preview, email adapter, sendBulk |
| 26 | Banners | Promotional banner CRUD, active query with date range, reorder |
| 27 | Campaigns | Push/email campaigns, audience targeting, scheduling, cron execution |
| 28 | Pharmacy | Prescription upload, pharmacist verification, controlled substance rules, order Rx flow |
| 29 | QuickCommerce | Express delivery, dark store inventory, rider pooling, SLA tracking |
| 30 | Corporate | Corporate accounts, departments, employee membership, spending limits, vendor rules, invoicing, reports |

### Tech Stack

- **Backend:** NestJS 11 modular monolith, TypeScript 5.9, Prisma 6, PostgreSQL 16 + PostGIS, Redis 7
- **Auth:** JWT (access+refresh), OTP via SMS, OAuth stubs (Google/Apple/Facebook)
- **Realtime:** Socket.IO + Redis adapter
- **Multi-tenancy:** `X-Tenant-Slug` header + `nestjs-cls` (AsyncLocalStorage) + RLS policies

### Frontend Apps (scaffolded, not feature-complete)

| App | Stack | Status |
|-----|-------|--------|
| `apps/admin-web` | Vue 3 + PrimeVue 4 (Freya theme) | Scaffolded |
| `apps/customer-web` | Vue 3 + Tailwind CSS v4 | Scaffolded |
| Flutter mobile (customer + driver) | Flutter | Not started |

### Key API Patterns for Frontend Integration

- **Base URL:** `http://localhost:3000/api/v1/`
- **Auth header:** `Authorization: Bearer <token>`
- **Tenant header:** `X-Tenant-Slug: <slug>` (required on all tenant-scoped endpoints)
- **Client header:** `X-Client-App: admin-web | customer-mobile | driver-mobile`
- **Response format:** `{ data: ... }` or `{ data: [...], meta: { total } }` for paginated
- **Auth flow:** SaaS signup → admin token; Phone OTP → customer/driver token
- **Roles:** PLATFORM_SUPER_ADMIN, TENANT_ADMIN, SUPPORT_AGENT, VENDOR_OWNER, VENDOR_STAFF, PICKER, DRIVER, CUSTOMER

### Key Design Decisions

- JWT does NOT contain vendorId or driverProfileId — look up from DB
- TransformInterceptor wraps all responses in `{ data: ... }`
- Pagination: `?page=1&limit=20` → response includes `meta.total`
- Order state machine: PENDING → ACCEPTED → PREPARING → READY → PICKED_UP → ON_THE_WAY → DELIVERED
- VendorType enum: RESTAURANT, GROCERY, PHARMACY, PARCELS, OTHER

---

## Remaining Work Options

Choose what to work on next:

### Option A: Admin Web Dashboard (Vue 3 + PrimeVue 4)
Full admin panel with all management screens:
- Dashboard (KPIs, charts)
- Tenant management
- Vendor management + KYC
- Order management
- Driver management
- Customer management
- Corporate accounts
- Analytics
- Support tickets
- Campaigns/banners
- Settings

### Option B: Customer Web App (Vue 3 + Tailwind)
Customer-facing ordering experience:
- Auth (phone OTP)
- Vendor browsing + search
- Product catalog
- Cart + checkout
- Order tracking (realtime)
- Profile + addresses
- Reviews

### Option C: Backend Integration Hooks
Wire `CorporateOrdersService` into the actual `OrdersService.createFromCart()` flow:
- Add `corporateAccountId?`, `departmentId?`, `costCenter?` to `CreateOrderDto`
- Call `validateCorporateOrder()` before order creation
- Call `recordCorporateSpending()` after order creation
- Call `reverseCorporateSpending()` on order cancel

### Option D: Something else
Tell me what you'd like to build next.

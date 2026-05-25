# Resume Prompt — Phase 10: Admin Dashboard (Phase 2)

Paste everything below the line into a new Claude Code session.

---

## Context

I'm building a **Delivary platform** — a multi-tenant food delivery SaaS system. NestJS 11 modular monolith, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest for testing.

**All backend phases (1-8) are COMPLETE.** The API is feature-complete with 30 modules, 67 Prisma models, 720 tests across 95 files, all passing.

**Frontend Phase 9A (Admin Dashboard Phase 1) is COMPLETE** on branch `feat/admin-dashboard-phase1`.

---

## What's Been Completed

### Backend (Phases 1-8) — DONE

| Metric | Count |
|--------|-------|
| Modules | 30 |
| Prisma Models | 67 |
| Source Files | ~263 |
| Test Files | 95 |
| Tests | 720 |
| API Endpoints | ~180+ |

### Frontend Phase 9A (Admin Dashboard Phase 1) — DONE

**Branch:** `feat/admin-dashboard-phase1` (7 commits, +1,727 lines, 20 files)

| Component | Status |
|-----------|--------|
| Shared composables (usePagination, useToast) | Done |
| Shared components (StatusBadge, PageHeader) | Done |
| Vendors API + Pinia Store | Done |
| Vendors List View (DataTable, filters, create dialog) | Done |
| Vendor Detail View (KYC approve/suspend, edit, branches) | Done |
| Orders API + Pinia Store | Done |
| Orders List View (DataTable, status filter, pagination) | Done |
| Order Detail View (status transitions, timeline, items) | Done |
| Analytics API | Done |
| Dashboard (KPIs, Chart.js trends, top vendors table) | Done |
| Routes + Sidebar Navigation (Operations group) | Done |
| i18n EN/AR (vendors, orders, dashboard sections) | Done |
| Build verification (vue-tsc + vite build) | Done |

---

## Current Architecture (Admin Web)

```
apps/admin-web/src/
├── api/
│   ├── client.ts           — Axios instance, JWT interceptor, refresh, tenant slug
│   ├── auth.api.ts         — OTP, email login, refresh, getMe, logout
│   ├── tenants.api.ts      — Tenant CRUD
│   ├── geography.api.ts    — Countries, cities, zones
│   ├── vendors.api.ts      — Vendor CRUD + branches
│   ├── orders.api.ts       — Admin orders list, detail, status update, cancel
│   └── analytics.api.ts    — Dashboard KPIs, time-series, top vendors/products
├── composables/
│   ├── useDirection.ts     — RTL/LTR direction
│   ├── usePagination.ts    — Server-side pagination (page, limit, total, first)
│   └── useToast.ts         — success/error/warn toast wrapper
├── components/
│   ├── StatusBadge.vue     — Reusable status Tag with color map
│   └── PageHeader.vue      — Title + subtitle + #actions slot
├── stores/
│   ├── auth.ts             — JWT tokens, user profile, login/logout
│   ├── tenant.ts           — Current tenant, tenants list
│   ├── vendors.ts          — Vendors CRUD + branches
│   └── orders.ts           — Orders list, detail, status transitions
├── views/
│   ├── auth/LoginView.vue
│   ├── dashboard/DashboardView.vue  (upgraded: KPIs + charts)
│   ├── tenants/TenantsListView.vue
│   ├── tenants/TenantConfigView.vue
│   ├── geography/ZonesView.vue
│   ├── vendors/VendorsListView.vue
│   ├── vendors/VendorDetailView.vue
│   ├── orders/OrdersListView.vue
│   └── orders/OrderDetailView.vue
├── layouts/AdminLayout.vue �� Sidebar (collapsible, RTL), topbar, router-view
├── router/index.ts         — Auth guard, role guard, lazy routes
└── i18n/ (en.json, ar.json) — Full EN/AR for all views
```

### Tech Stack
- Vue 3.5 + TypeScript 5.6
- PrimeVue 4.3 (Aura theme)
- Pinia 2 (composition stores)
- vue-router 4 (lazy loading, auth guards)
- vue-i18n 10 (EN/AR, RTL support)
- Axios (JWT interceptor, auto-refresh)
- Chart.js (via PrimeVue Chart component)

### Key Patterns
- **API modules:** `src/api/<module>.api.ts` — typed Axios calls, exports types + api object
- **Stores:** `src/stores/<module>.ts` — Pinia composition API, refs + async actions
- **Views:** `src/views/<module>/<Name>View.vue` — script setup, PrimeVue components
- **Pagination:** `usePagination()` → `{ page, limit, total, first, setFromMeta }`
- **Toasts:** `useAppToast()` → `{ success, error, warn }`
- **Status display:** `<StatusBadge :status="entity.status" />`
- **Page layout:** `<PageHeader :title="..." :subtitle="..."><template #actions>...</template></PageHeader>`
- **DataTable:** Lazy mode, server-side pagination, `@page` event, `stripedRows`

---

## What's Next — Phase 10 (Admin Dashboard Phase 2)

### Option A: Drivers + Customers Management
- **Drivers:** List (DataTable), Detail (profile, documents, vehicles, review/approve)
- **Customers:** List (DataTable with search), Detail (addresses, order history, favorites)
- Both follow the same patterns as Vendors/Orders

### Option B: Corporate + Promotions + Campaigns
- **Corporate Accounts:** List, Detail (departments, members, spending limits, invoices)
- **Promotions/Coupons:** List, Create/Edit with validation rules
- **Campaigns:** List, Create (push/email, audience targeting, scheduling)
- **Banners:** List, Create, reorder

### Option C: Support + Pharmacy + Analytics Expansion
- **Support Tickets:** List, Detail (assignment, escalation, status transitions, chat)
- **Pharmacy:** Prescriptions list, verification flow, controlled substances
- **Analytics Expansion:** Vendor dashboard, driver dashboard, more chart types

### Option D: Something else
Tell me what to build next.

---

## Backend API Reference (for Phase 2 views)

### Drivers API (`/api/v1/drivers`)
- `POST /` — Create driver profile
- `GET /` — List drivers (admin, paginated)
- `GET /:id` — Get driver by ID
- `PATCH /:id` — Update driver
- `POST /:id/documents/:docId/review` — Review/approve document
- Enums: `DriverStatus` = PENDING_ONBOARDING | DOCUMENTS_SUBMITTED | APPROVED | SUSPENDED | BANNED

### Customers API (`/api/v1/customers`)
- `GET /me/addresses` — Customer addresses
- `POST /me/addresses` — Add address
- `GET /me/favorites` — Favorite vendors
- Note: Customer list for admin may use `/api/v1/admin/users?role=CUSTOMER` or similar

### Corporate API (`/api/v1/corporate`)
- Full CRUD for accounts, departments, members
- Spending limits, vendor rules, invoices, reports

### Tickets API (`/api/v1/tickets`)
- `POST /` — Create ticket
- `GET /` — List tickets (paginated)
- `GET /:id` — Get ticket detail
- `PATCH /:id/assign` — Assign agent
- `PATCH /:id/escalate` — Escalate
- `PATCH /:id/resolve` — Resolve
- `PATCH /:id/close` — Close

### Campaigns API (`/api/v1/campaigns`)
- CRUD for campaigns (push/email)
- Audience targeting, scheduling, cron execution

### Banners API (`/api/v1/banners`)
- CRUD for promotional banners
- Active query with date range, reorder

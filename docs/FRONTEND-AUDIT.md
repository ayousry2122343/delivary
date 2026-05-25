# Delivary — Frontend Structural Audit

**Date:** 2026-05-08

---

## admin-web (Vue 3 + PrimeVue 4 Freya)

### Routes (4 of ~28 needed)
- `/login` — auth page
- `/` — dashboard
- `/tenants` — tenant management
- `/tenant-config` — tenant configuration
- `/zones` — delivery zone management

**Missing views for 24 modules:** Vendors, Catalog, Orders, Drivers, Dispatch, Payments, Wallet, Promotions, Reviews, Notifications, Search, Compliance, Analytics (charts), Tickets, SupportChat, EmailTemplates, Banners, Campaigns, Pharmacy, Cart (admin view), Customers, SaaS.

### API Services (3 of 28)
| Status | Service |
|--------|---------|
| Exists | `auth.api.ts`, `tenants.api.ts`, `geography.api.ts` |
| Missing | All 25 other backend modules |

### Auth: IMPLEMENTED
- JWT stored in Pinia store
- Auto-refresh on 401 via axios interceptor
- Logout wired
- Route guards enforce `requiresAuth` and role checks

### Multi-tenancy: CONFIGURED
- `X-Tenant-Slug` injected via request interceptor (from env or localStorage)
- `X-Client-App: admin-web` header set

### TypeScript Types: MINIMAL
- 3 type sets exported (UserProfile, AuthTokens, Tenant, Country, City, DeliveryZone)
- No shared-types package consumed
- No backend DTO sync mechanism

---

## customer-web (Vue 3 + Tailwind v4)

### Routes (2 of ~15 needed)
- `/login` — auth page
- `/` — home page

**Missing views:** Vendor browse, vendor detail, product list, cart, checkout, order tracking, order history, profile, addresses, favorites, reviews, notifications, search, prescriptions.

### API Services (1 of 28)
| Status | Service |
|--------|---------|
| Exists | `auth.api.ts` |
| Missing | All 27 other backend modules |

### Auth: IMPLEMENTED
- Same pattern as admin-web
- `X-Client-App: customer-web` header

### Multi-tenancy: CONFIGURED
- Same interceptor pattern as admin-web

### Socket.IO: NOT CONNECTED
- No socket-related code in either frontend
- Order tracking real-time updates not wired

### Ordering Flow: NOT WIRED
- No browse → cart → checkout → track flow exists
- Cart component does not exist
- Checkout component does not exist

---

## Shared Types Package

`packages/shared-types/` — **Does not exist.**

Backend response DTOs are defined inline in NestJS services. No mechanism exists to generate or sync TypeScript types between backend and frontend.

**Recommendation:** Generate shared types from backend DTOs or Prisma schema, publish as a workspace package, and consume in both frontends.

---

## Summary Matrix

| Dimension | admin-web | customer-web |
|-----------|-----------|--------------|
| Routes | 4/28 (14%) | 2/15 (13%) |
| API services | 3/28 (11%) | 1/28 (4%) |
| Auth | Complete | Complete |
| Multi-tenancy | Complete | Complete |
| Type safety | Minimal | None |
| Socket.IO | Not connected | Not connected |
| Core user flow | N/A | Not started |

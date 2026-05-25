# Frontend Audit Report

**Date:** 2026-05-08

---

## Architecture Overview

| App | Framework | UI Library | Router | State | API Client |
|-----|-----------|-----------|--------|-------|------------|
| admin-web | Vue 3 (Vite) | PrimeVue 4 | vue-router | Pinia | Axios |
| customer-web | Vue 3 (Vite) | Tailwind v4 | vue-router | Pinia | Axios |

### Shared Infrastructure
- `packages/shared-types/` — exists, exports 3 enums only (OrderStatus, UserRole, VendorType)
- `packages/design-tokens/` — exists (not audited)

---

## API Client Assessment

### admin-web (`src/api/client.ts`)
- [x] Axios configured with base URL from env
- [x] JWT Authorization header auto-attached
- [x] X-Tenant-Slug header from env or localStorage
- [x] X-Client-App set to `admin-web`
- [x] 401 interceptor with refresh token retry
- [x] Logout on refresh failure

### customer-web (`src/api/client.ts`)
- [x] Same configuration as admin-web
- [x] X-Client-App set to `customer-mobile` (should be `customer-web`)
- [ ] No Socket.IO client for real-time order tracking

**Assessment:** Both API clients are well-implemented with proper auth handling.

---

## Module Coverage Matrix

| Backend Module | Admin Views | Admin API Service | Customer Views | Customer API Service |
|---------------|-------------|-------------------|----------------|---------------------|
| Auth | Login | auth.api.ts | Login | auth.api.ts |
| Tenants | TenantsListView, TenantConfigView | tenants.api.ts | - | - |
| Geography | ZonesView | geography.api.ts | - | - |
| Dashboard/Analytics | DashboardView | - | - | - |
| **Vendors** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **Catalog** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **Orders** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **Customers** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **Cart** | N/A | N/A | **MISSING** | **MISSING** |
| **Drivers** | **MISSING** | **MISSING** | N/A | N/A |
| **Dispatch** | **MISSING** | **MISSING** | N/A | N/A |
| **Payments** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **Wallet** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **Promotions** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **Reviews** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **Notifications** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **Search** | N/A | N/A | **MISSING** | **MISSING** |
| **Compliance** | **MISSING** | **MISSING** | N/A | N/A |
| **Tickets** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **SupportChat** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **EmailTemplates** | **MISSING** | **MISSING** | N/A | N/A |
| **Banners** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **Campaigns** | **MISSING** | **MISSING** | N/A | N/A |
| **Pharmacy** | **MISSING** | **MISSING** | **MISSING** | **MISSING** |
| **SaaS** | N/A (signup page needed) | N/A | N/A | N/A |
| **Realtime** | N/A | N/A | **MISSING** | **MISSING** |

### Summary
- **Admin-web:** 4/~20 views implemented (20%)
- **Customer-web:** 2/~12 views implemented (17%)
- **API Services:** 3/~15 needed for admin, 1/~10 needed for customer

---

## Route Analysis

### admin-web Routes (4 total)
| Route | View | Auth | Role |
|-------|------|------|------|
| `/login` | LoginView | Guest only | - |
| `/` | DashboardView | Required | - |
| `/tenants` | TenantsListView | Required | PLATFORM_SUPER_ADMIN |
| `/tenant-config` | TenantConfigView | Required | - |
| `/zones` | ZonesView | Required | - |

### customer-web Routes (2 total)
| Route | View | Auth |
|-------|------|------|
| `/login` | LoginView | Guest only |
| `/` | HomeView | - |

**Missing Critical Customer Routes:**
- `/vendors` — Browse vendors
- `/vendors/:id` — Vendor detail + menu
- `/cart` — Shopping cart
- `/checkout` — Checkout flow
- `/orders` — Order history
- `/orders/:id` — Order tracking (needs Socket.IO)
- `/profile` — User profile + addresses
- `/search` — Product/vendor search

**Missing Critical Admin Routes:**
- `/vendors` — Vendor management (CRUD)
- `/orders` — Order management
- `/customers` — Customer list
- `/drivers` — Driver management
- `/dispatch` — Dispatch monitoring
- `/promotions` — Promo management
- `/payments` — Payment transactions
- `/analytics` — Analytics dashboard (more than current DashboardView)
- `/compliance` — Audit logs, GDPR
- `/tickets` — Support tickets
- `/pharmacy` — Prescription management

---

## Type Safety

### admin-web Types (`src/types/index.ts`)
Currently re-exports from API files:
- `UserProfile`, `AuthTokens` from auth.api
- `Tenant`, `TenantMe` from tenants.api
- `Country`, `City`, `DeliveryZone` from geography.api

**Missing types for:** Orders, Vendors, Products, Categories, Customers, Drivers, Payments, Wallet, Promotions, Reviews, etc.

### shared-types Package
Contents:
- `src/enums/order-status.enum.ts`
- `src/enums/user-role.enum.ts`
- `src/enums/vendor-type.enum.ts`

**Missing:** Response DTOs, request DTOs, common interfaces. The backend defines rich DTO classes that should be exported as interfaces.

---

## Auth Store Assessment

Both apps use a Pinia auth store (`src/stores/auth.ts`) with:
- Token storage (accessToken, refreshToken)
- User profile
- `init()` method for rehydration
- `refreshAccessToken()` for token rotation
- `logout()` for cleanup

This is solid and follows best practices.

---

## Recommendations

### Phase 1: Foundation (Week 1-2)
1. Create API service files for all 28 modules in both apps
2. Export all response DTO interfaces from shared-types
3. Set up Socket.IO client in customer-web

### Phase 2: Admin MVP (Week 3-4)
4. Vendor management views (CRUD + branches)
5. Order management views (list + detail + status update)
6. Customer list view
7. Analytics dashboard enhancement

### Phase 3: Customer MVP (Week 4-6)
8. Vendor browse + menu views
9. Cart + checkout flow
10. Order history + real-time tracking
11. Profile + addresses
12. Search

### Phase 4: Full Feature Parity (Week 6-8)
13. Driver management (admin)
14. Dispatch monitoring (admin)
15. Payment/wallet views
16. Promotions management
17. Pharmacy views
18. Compliance/tickets (admin)

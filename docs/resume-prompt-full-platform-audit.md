# Resume Prompt — Full Platform Audit & Comprehensive Testing

Paste everything below the line into a new Claude Code session. Set effort to max first: `/effort max`

---

## Mission

You are a **senior QA architect and platform auditor** performing a comprehensive, multi-dimensional audit of the Delivary platform. This is not routine testing — this is a deep, systematic investigation across every layer of the system to find bugs, gaps, security holes, business logic errors, performance issues, and UX problems before they reach production.

Think like a hostile auditor who is paid to find problems. Be thorough, creative, and paranoid.

## Platform Overview

**Delivary** is a multi-tenant food delivery SaaS (Talabat/Uber Eats clone). NestJS 11 modular monolith, Prisma 6, PostgreSQL 16 + PostGIS, Redis 7, Socket.IO, TypeScript 5.9.

**28 backend modules**, 57 Prisma models, 238 source files, 538 existing e2e tests (78 test files), all passing.

Frontend: Vue 3 admin-web (PrimeVue 4), Vue 3 customer-web (Tailwind v4) — scaffolded, not feature-complete.

Working directory: `/home/ayousry/Desktop/db_manager/systems/delivary`
API source: `apps/api/`
Admin frontend: `apps/admin-web/`
Customer frontend: `apps/customer-web/`

### Architecture
- Multi-tenancy: `X-Tenant-Slug` header → `TenantContextService` (AsyncLocalStorage) → DB-level RLS
- Auth: JWT (access+refresh), Phone OTP, email/password, OAuth stubs
- Response wrapper: `TransformInterceptor` → `{ data: ... }` / `{ data: [...], meta: { total } }`
- **CRITICAL**: `prisma db push` NOT `prisma migrate dev` (migration drift exists)
- Roles: PLATFORM_SUPER_ADMIN, TENANT_ADMIN, SUPPORT_AGENT, VENDOR_OWNER, VENDOR_STAFF, PICKER, DRIVER, CUSTOMER

### Module Map

| Phase | Module | Key Features |
|-------|--------|-------------|
| 1-2 | Health, Auth, Tenants, SaaS | OTP, JWT, multi-tenancy, RLS, signup |
| 3 | Admin, Geography | Zones, PostGIS, Redis geo-cache |
| 4 | Vendors, Catalog | Branches, KYC, products, modifiers, variants |
| 5 | Customers, Cart, Orders | Addresses, multi-vendor carts, state machine |
| 5 | Drivers, Dispatch, Realtime | PostGIS nearest, auto-assign, Socket.IO |
| 6 | Payments, Wallet, Promotions | Gateway adapter, double-entry, coupons |
| 6 | Reviews, Notifications, Search | Ratings, push/read, unified search |
| 7 | Compliance | Audit log, GDPR, consent |
| 7 | Analytics | KPIs, time-series, daily cron snapshots |
| 7 | Tickets, SupportChat | Ticket lifecycle, message threads |
| 7 | EmailTemplates, Banners, Campaigns | Templates, banners, push/email campaigns |
| 8 | Pharmacy | Prescriptions, Rx verification, controlled substances |

---

## Audit Dimensions

Execute each dimension below **in order**. For each dimension, produce:
1. A findings report with severity (CRITICAL / HIGH / MEDIUM / LOW)
2. Concrete fix recommendations
3. New test cases that would catch the issue

### Dimension 1: Backend API — Endpoint Coverage Audit

**Goal:** Find untested endpoints, missing edge cases, and gaps in the existing 538 tests.

**Method:**
1. For each of the 28 modules, extract every controller endpoint (method + path + roles)
2. Cross-reference against existing test files — which endpoints have NO test?
3. For tested endpoints, check: are error paths tested? Are role boundaries tested? Are pagination edge cases tested?
4. Check for these common gaps:
   - Tenant isolation: Can tenant A's data leak to tenant B? Test cross-tenant access for EVERY model.
   - Role escalation: Can a CUSTOMER access VENDOR_OWNER endpoints? Test EVERY role boundary.
   - Soft-delete bypass: Do queries filter `deletedAt: null` everywhere?
   - Pagination: What happens at page=0? page=-1? limit=999999?
   - Empty states: What happens when there are no results?
   - Concurrent mutations: Two users editing the same entity simultaneously
   - Missing fields: What does the API return when optional fields are null?

**Deliverable:** Create `test/audit/` directory with gap-filling tests.

### Dimension 2: Business Logic — State Machine & Flow Integrity

**Goal:** Verify every business flow works end-to-end and state machines have no illegal transitions.

**Method:**
1. **Order State Machine**: Map every possible transition. Test that EVERY invalid transition returns an error:
   - PENDING → DELIVERED (skip steps) should fail
   - CANCELLED → ACCEPTED should fail  
   - PENDING_RX_VERIFICATION → PREPARING should fail
   - Test that only authorized roles can trigger each transition
   
2. **Prescription Flow**: 
   - Upload → Verify → Use in order → Reuse in another order (reusability)
   - Upload → Reject → Resubmit → Verify (full cycle)
   - Upload → Reject 3x → Block → Try resubmit (should fail)
   - Controlled substance → Verify → Check audit log exists
   
3. **Payment Flow**:
   - Create order → Initiate payment → Complete → Verify wallet entries
   - Create order → Initiate payment → Refund → Verify refund entries
   - Double-payment prevention (pay twice for same order)
   
4. **Dispatch Flow**:
   - Create order → Auto-assign driver → Accept → Complete delivery
   - Create order → Auto-assign driver → Reject → Re-assign to next nearest
   - Create order → No drivers available → What happens?
   - Driver timeout (30s) → Auto-reassign

5. **Cart → Order → Delivery**: Full golden path from adding items to delivery confirmation

**Deliverable:** Create `test/integration/` directory with cross-module flow tests.

### Dimension 3: Security Audit

**Goal:** Find OWASP Top 10 vulnerabilities and auth/authz bypasses.

**Method:**
1. **Injection Testing**:
   - SQL injection via search params, filters, order-by fields
   - NoSQL injection via JSON payloads
   - XSS via user-controlled strings (names, notes, descriptions) — are they sanitized?
   - Command injection via any shell-executing code

2. **Authentication Bypass**:
   - Expired JWT — does it fail?
   - Malformed JWT — does it fail gracefully?
   - JWT with wrong tenant — does it fail?
   - Refresh token reuse after rotation — does it fail?
   - Rate limiting on OTP — can you brute-force the 6-digit code?

3. **Authorization Bypass (IDOR)**:
   - Access another user's order by guessing ID (cuid is not sequential, but test anyway)
   - Access another tenant's data with valid JWT from different tenant
   - Access admin endpoints with customer token
   - Modify resources belonging to another vendor

4. **Data Exposure**:
   - Do responses leak sensitive fields? (passwordHash, tokenHash, internal IDs)
   - Are error messages too detailed in production mode?
   - Is the Swagger endpoint exposed?

5. **Rate Limiting & DoS**:
   - Is there rate limiting on login/OTP endpoints?
   - What happens with massive payloads (1MB JSON body)?
   - What happens with deeply nested JSON?

**Deliverable:** Create `test/security/` directory with security tests + a `SECURITY-FINDINGS.md` report.

### Dimension 4: Data Integrity & Database Audit

**Goal:** Verify database constraints, referential integrity, and data consistency.

**Method:**
1. **Schema Audit**:
   - Are all required indexes in place for query performance?
   - Are unique constraints correct? (duplicate slug, duplicate email+tenant, etc.)
   - Are cascade deletes configured correctly? (deleting a vendor cascades to branches, products?)
   - Are there orphan records possible? (OrderItem without Order?)
   
2. **Multi-tenancy Integrity**:
   - Run: For EVERY model with `tenantId`, verify that queries ALWAYS include tenant filter
   - Check for any raw SQL queries that might skip tenant filtering
   - Verify RLS policies are in place and enforced

3. **Financial Data**:
   - Verify Decimal precision (10,2) is correct for all money fields
   - Verify wallet double-entry: sum of debits = sum of credits for every account
   - Verify order totals: subtotal + tax + deliveryFee - discount = total

4. **Temporal Data**:
   - Verify `createdAt` / `updatedAt` are set correctly
   - Verify soft-delete (`deletedAt`) is respected in ALL queries
   - Verify expired tokens are cleaned up

**Deliverable:** Create `test/data-integrity/` directory + run queries to verify existing data.

### Dimension 5: Performance & Scalability Audit

**Goal:** Identify N+1 queries, missing indexes, slow endpoints, and scalability bottlenecks.

**Method:**
1. **N+1 Query Detection**:
   - For each endpoint that returns lists with relations, verify Prisma `include` is used (not separate queries)
   - Check: `listByVendor`, `listProducts`, `listOrders`, `searchVendors`

2. **Index Coverage**:
   - For every `WHERE` clause in services, verify a matching database index exists
   - Check compound indexes are in the right order (most selective first)
   
3. **Pagination**:
   - Verify ALL list endpoints support pagination
   - Verify no endpoint returns unbounded results
   
4. **Cron Job Safety**:
   - Analytics daily snapshot — what if it runs twice?
   - Campaign execution — idempotent? What if server restarts mid-execution?

5. **Redis Usage**:
   - Verify Redis is used for frequently-accessed data (geo-cache, sessions)
   - Check for cache invalidation issues

**Deliverable:** Performance findings report with specific query/index recommendations.

### Dimension 6: Frontend Audit (Structural)

**Goal:** Assess frontend code quality, API integration readiness, and missing features.

**Method:**
1. **Admin Web (`apps/admin-web/`)**:
   - Map all views/routes — which API endpoints do they need?
   - Check: are API service files created for all 28 backend modules?
   - Check: are TypeScript types/interfaces matching backend DTOs?
   - Check: is auth (JWT storage, refresh, logout) implemented?
   - Check: is multi-tenancy (X-Tenant-Slug header) configured in API client?
   - Check: are forms validated matching backend DTO validation?
   
2. **Customer Web (`apps/customer-web/`)**:
   - Same checks as admin-web
   - Additional: is the ordering flow (browse → cart → checkout → track) wired up?
   - Additional: is real-time (Socket.IO for order tracking) connected?
   
3. **Shared Types (`packages/shared-types/`)**:
   - Are response DTOs exported for frontend consumption?
   - Are they in sync with backend?

**Deliverable:** `FRONTEND-AUDIT.md` with a matrix of what exists vs. what's needed.

### Dimension 7: AI-Powered Smart Testing

**Goal:** Use AI reasoning to generate adversarial, creative, and edge-case tests that a human tester would miss.

**Method:**
1. **Adversarial User Scenarios**:
   - Malicious customer: tries to order from a suspended vendor
   - Malicious vendor: tries to mark orders as delivered without driver confirmation
   - Malicious driver: tries to accept orders from a different tenant
   - Race condition: two customers claim the last stock item simultaneously
   - Time-travel: customer creates order with `scheduledAt` in the past
   
2. **Complex Business Scenarios**:
   - Customer with active cart adds item, vendor disables that product, customer tries to checkout
   - Driver accepts order, goes offline, dispatch timeout triggers, order stuck?
   - Prescription verified, order created, prescription then re-rejected — what happens to the order?
   - Coupon applied to cart, coupon expires before checkout — is it still applied?
   - Wallet payment: user has partial balance — does it fail or split payment?
   
3. **Data Edge Cases**:
   - Unicode/Arabic names with special characters (emoji in product name?)
   - Maximum length strings in every field
   - Boundary values: price = 0, quantity = 0, negative values
   - Null/undefined in every optional field simultaneously
   
4. **Concurrency & Timing**:
   - Simultaneous order creation from same cart (double order?)
   - Refresh token used simultaneously from two devices
   - Two pharmacists verify same prescription at the same time
   - OTP verification with expired challenge

**Deliverable:** Create `test/adversarial/` directory with creative edge-case tests.

---

## Execution Strategy

1. **Start with Dimension 1** (endpoint coverage) — it gives you the map of what exists
2. **Then Dimension 3** (security) — highest impact findings
3. **Then Dimension 2** (business logic) — catches flow bugs
4. **Then Dimension 7** (AI adversarial) — catches what humans miss
5. **Dimensions 4, 5, 6** can be parallelized after the first four

For each dimension:
- Read the actual source code (don't assume from names)
- Write actual runnable tests (not just descriptions)
- Run the tests and report pass/fail
- File findings with severity
- Commit test files with descriptive messages

## Output

At the end, produce:
1. **AUDIT-REPORT.md** — Executive summary with all findings by severity
2. **Test files** — All new tests in appropriate directories
3. **SECURITY-FINDINGS.md** — Security-specific findings (may contain sensitive details)
4. **FRONTEND-AUDIT.md** — Frontend gap analysis
5. **REMEDIATION-PLAN.md** — Prioritized fix plan (Critical → Low)

## Rules

- Read actual code before making claims
- Every finding must have a concrete test or query that demonstrates it
- Don't generate false positives — verify before reporting
- Prioritize findings that could cause data loss, security breaches, or financial errors
- Use `prisma db push` NOT `prisma migrate dev`
- Use Vitest + supertest for all backend tests
- All tests must actually run and produce results

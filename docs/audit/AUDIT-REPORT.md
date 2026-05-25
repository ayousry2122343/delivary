# Delivary Platform Audit Report

**Date:** 2026-05-08
**Auditor:** Claude (AI-assisted)
**Platform:** Delivary Multi-Tenant Food Delivery SaaS
**Stack:** NestJS 11, Prisma 6, PostgreSQL 16 + PostGIS, Redis 7, Socket.IO, TypeScript 5.9
**Scope:** 28 modules, 57 Prisma models, ~120 API endpoints

---

## Executive Summary

Starting from 538 existing tests across 44 test files, this audit added **107 new tests** across 6 new test files, bringing the total to **645 passing tests** (84 files). One pre-existing failure in `pharmacy-orders.e2e-spec.ts` (audit log not created for controlled substance orders) was documented but not introduced by this audit.

### Findings by Severity

| Severity | Count | Key Issues |
|----------|-------|-----------|
| **CRITICAL** | 1 | Cross-tenant data creation via slug header manipulation |
| **HIGH** | 3 | Admin bypasses state machine validation, campaign execution not idempotent, N+1 queries in analytics snapshot cron |
| **MEDIUM** | 6 | Cart modifier/variant queries lack tenant scoping, ~30 unbounded findMany calls, favorites duplicate check misses tenant, XSS payloads stored unsanitized, missing pagination cap on limit parameter, campaign user query unbounded |
| **LOW** | 4 | Frontend coverage gap (4/28 modules wired), shared-types package minimal, AuditLog/ConsentRecord nullable tenantId, compliance service deletedAt cascades to related data |

### Test Coverage Added

| Dimension | Test File | Tests |
|-----------|-----------|-------|
| D1: Endpoint Coverage | `test/audit/untested-endpoints.e2e-spec.ts` | 16 |
| D2: State Machine | `test/audit/order-state-machine.e2e-spec.ts` | 28 |
| D3: Auth Boundaries | `test/audit/auth-boundaries.e2e-spec.ts` | 31 |
| D7: Cross-Tenant | `test/adversarial/cross-tenant.e2e-spec.ts` | 14 |
| D7: Data Edge Cases | `test/adversarial/data-edge-cases.e2e-spec.ts` | 14 |
| D7: Race Conditions | `test/adversarial/race-conditions.e2e-spec.ts` | 5 |

---

## Dimension 1: Endpoint Coverage Audit

### Previously Untested Endpoints (now covered)
1. `POST /dispatch/:id/cancel` — dispatch cancellation
2. `POST /notifications/broadcast` — admin broadcast
3. `GET /orders/vendor` — vendor order list
4. `DELETE /drivers/:driverId/vehicles/:id` — vehicle deletion
5. `GET /admin/vendors/:vendorId/branches/:id` — branch detail
6. `PATCH /admin/vendors/:vendorId/branches/:id` — branch update
7. `DELETE /admin/vendors/:vendorId/branches/:id` — branch delete
8. `POST /reviews/:id/reply` — vendor review reply
9. `GET /wallet/admin/user/:userId` — admin wallet lookup
10. `POST /auth/social/login` — social OAuth login

### Systematic Gaps Filled
- 14 endpoints tested for 401 (unauthenticated)
- 17 role escalation scenarios tested for 403
- 28 order state machine transition tests
- Full order lifecycle: PENDING → ACCEPTED → PREPARING → READY → PICKED_UP → ON_THE_WAY → DELIVERED → REFUNDED

---

## Dimension 2: Business Logic — State Machine Integrity

### Order State Machine Findings

**[HIGH] Admin bypasses all state machine validation** (`orders.service.ts:293`)
- When `isAdmin=true`, the `VALID_TRANSITIONS` map is skipped entirely
- An admin can transition DELIVERED → PENDING, CANCELLED → ACCEPTED, etc.
- Impact: Admins can create invalid order states
- Fix: Define a separate `ADMIN_TRANSITIONS` map that allows broader but still valid transitions

**[MEDIUM] CANCELLED and REFUNDED are not listed as terminal states**
- No entry in `VALID_TRANSITIONS` for CANCELLED or REFUNDED
- Non-admin transitions from these states fail correctly (empty allowed list)
- But admin can transition from them

### Prescription Flow
- PENDING_RX_VERIFICATION → ACCEPTED/CANCELLED transitions work correctly
- Order creation correctly requires prescriptionId for Rx products
- validateForOrder is called before order creation

---

## Dimension 3: Security Audit

See [SECURITY-FINDINGS.md](./SECURITY-FINDINGS.md) for detailed security findings.

### Summary
- **CRITICAL**: Cross-tenant data creation via X-Tenant-Slug header manipulation
- No SQL injection found — Prisma parameterizes all queries, `$queryRawUnsafe` in dispatch uses parameterized placeholders
- passwordHash excluded from all response DTOs
- JWT refresh token rotation implemented
- XSS payloads stored as-is in database (no sanitization) — frontend must escape

---

## Dimension 4: Data Integrity & Database Audit

See [DATA-INTEGRITY-PERFORMANCE.md](./DATA-INTEGRITY-PERFORMANCE.md) for detailed findings.

### Key Findings
- **[MEDIUM] Cart variant/modifier lookups lack tenant scoping** — `cart.service.ts:44-62`
- **[MEDIUM] ~30 unbounded findMany calls** across services
- **[LOW] AuditLog, ConsentRecord, DataRequest have nullable tenantId** — no FK to Tenant
- Cascade deletes are correctly configured (Cascade for owned children, Restrict for critical references)
- Soft-delete filtering properly applied in vendors, products, categories, addresses, branches
- Financial Decimal precision is appropriate (10,2 for orders, 12,2 for wallets)

---

## Dimension 5: Performance & Scalability Audit

### Key Findings

**[HIGH] N+1 queries in analytics snapshot cron** (`snapshot.service.ts:86-98`)
- Iterates all vendors per tenant, making 2 queries per vendor
- For 100 vendors: 200+ queries per tenant per cron run
- Fix: Batch aggregate queries with GROUP BY vendorId

**[HIGH] Campaign execution not idempotent** (`campaigns.service.ts:213-229`)
- Queries SCHEDULED campaigns, then processes in loop
- If server restarts mid-loop, re-run processes already-sent campaigns
- Fix: Update status to PROCESSING before sending, use unique constraint

**[MEDIUM] No pagination cap on limit parameter**
- Most DTOs don't enforce a maximum limit
- `limit=999999` accepted on all list endpoints
- Fix: Add `@Max(100)` to all limit parameters

### Index Coverage
- Order model well-indexed: [tenantId, userId], [tenantId, vendorId], [tenantId, status], [tenantId, createdAt]
- All major query patterns have matching composite indexes
- Missing: No index on `DispatchAssignment.status` standalone (always queried with tenantId, which is indexed)

---

## Dimension 6: Frontend Audit

See [FRONTEND-AUDIT.md](./FRONTEND-AUDIT.md) for full matrix.

### Summary
- **Admin-web**: 4 views implemented (Login, Dashboard, Zones, TenantConfig) out of ~20 needed
- **Customer-web**: 2 views implemented (Login, Home) out of ~12 needed
- Both apps have proper JWT auth with refresh token rotation
- Both apps correctly set X-Tenant-Slug and X-Client-App headers
- shared-types package exists but only exports 3 enums (OrderStatus, UserRole, VendorType)
- API service files: Admin has 3 (auth, geography, tenants), Customer has 1 (auth)

---

## Dimension 7: AI-Powered Adversarial Testing

### CRITICAL Finding: Cross-Tenant Data Leak
**Test:** `cross-tenant.e2e-spec.ts` — "FINDING: Tenant A customer CAN add address under Tenant B slug"

A user authenticated via Tenant A's JWT can create resources in Tenant B by setting `X-Tenant-Slug` to Tenant B's slug. The system derives tenant context from the header, not from the JWT token's tenant claim.

### Race Condition Results
- Concurrent cart additions: handled correctly (quantities accumulate)
- Double order from same cart: correctly prevented (cart deleted in transaction)
- Double cancel: correctly returns 400 on second attempt
- Concurrent accept + cancel: both may succeed (no optimistic locking), but final state is valid

### Data Edge Cases
- Unicode/Arabic/emoji: accepted and stored correctly
- SQL injection: safe (Prisma parameterization)
- XSS payloads: stored as-is (frontend responsibility to escape)
- Invalid data types: properly rejected by ValidationPipe
- Deeply nested JSON: handled safely

---

## Pre-existing Issues (Not Introduced by Audit)

1. **pharmacy-orders.e2e-spec.ts** — "Create order with controlled substance + verified prescription -> audit log created" expects `auditLogs.length >= 1` but gets 0. The audit log is not being created during order creation for controlled substance orders.

---

## Recommendations

1. **Immediate (CRITICAL)**: Validate JWT tenant claim matches X-Tenant-Slug header in auth guard
2. **High Priority**: Add admin transition validation, make campaign execution idempotent, fix N+1 in analytics
3. **Medium Priority**: Add tenant scoping to cart lookups, cap pagination limits, investigate pharmacy audit log
4. **Low Priority**: Expand frontend views, add more shared-types exports, add index on dispatch status

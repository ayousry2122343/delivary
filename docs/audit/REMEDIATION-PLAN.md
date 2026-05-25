# Remediation Plan

**Date:** 2026-05-08
**Priority Order:** Critical → High → Medium → Low

---

## P0 — Critical (Fix Immediately)

### 1. Cross-Tenant Data Creation via Slug Header

**Finding:** SEC-001
**Effort:** ~2 hours
**Files:** `src/modules/auth/guards/jwt-auth.guard.ts` or `src/infrastructure/middleware/tenant.middleware.ts`

**Action:**
Add validation in the JWT auth guard or tenant middleware to compare the JWT's `tenantId` claim against the tenant resolved from `X-Tenant-Slug`. Reject requests where they don't match.

```typescript
// In the JWT guard's canActivate():
const jwtTenantId = request.user?.tenantId;
const headerTenantId = this.tenantCtx.getTenantId();
if (jwtTenantId && headerTenantId && jwtTenantId !== headerTenantId) {
  throw new ForbiddenException('Token tenant does not match request tenant');
}
```

**Test:** The cross-tenant adversarial test should change from documenting the finding to asserting 403.

---

## P1 — High (Fix This Sprint)

### 2. Admin State Machine Bypass

**Finding:** SEC-002 / Dimension 2
**Effort:** ~1 hour
**File:** `src/modules/orders/orders.service.ts`

**Action:**
Replace the `if (!isAdmin)` bypass with a restricted admin transition map:

```typescript
const ADMIN_TRANSITIONS: Record<string, string[]> = {
  ...VALID_TRANSITIONS,
  CANCELLED: ['PENDING'],        // admin can reopen cancelled orders
  DELIVERED: ['REFUNDED'],       // already in normal map
  REFUNDED: [],                  // truly terminal
};
```

### 3. Campaign Execution Idempotency

**Finding:** Dimension 5
**Effort:** ~2 hours
**File:** `src/modules/campaigns/campaigns.service.ts`

**Action:**
1. Add `PROCESSING` to CampaignStatus enum
2. Atomically update status to PROCESSING before sending
3. On success, update to SENT; on failure, revert to SCHEDULED with retry count
4. Add unique constraint on campaign + execution date to prevent double-processing

### 4. Analytics Snapshot N+1 Fix

**Finding:** Dimension 5
**Effort:** ~3 hours
**File:** `src/modules/analytics/snapshot.service.ts`

**Action:**
Rewrite `computeTenantSnapshot` to use a single aggregated query:
```sql
SELECT vendor_id, COUNT(*) as order_count, SUM(total) as revenue, ...
FROM orders
WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
GROUP BY vendor_id
```
Then batch upsert the results.

---

## P2 — Medium (Fix Next Sprint)

### 5. Cart Tenant Scoping

**Effort:** ~30 minutes
**File:** `src/modules/cart/cart.service.ts`

**Action:**
- Line 44: Add `product: { tenantId }` to variant findFirst
- Line 61: Add `group: { product: { tenantId } }` to modifier findMany

### 6. Pagination Limit Cap

**Effort:** ~1 hour
**Files:** All DTO files with `limit` property

**Action:**
Add `@Max(100)` decorator to all `limit` parameters. Example:
```typescript
@IsOptional()
@IsInt()
@Min(1)
@Max(100)
limit?: number;
```

### 7. Unbounded Query Safety Caps

**Effort:** ~2 hours
**Files:** Multiple services

**Action:**
Add `take: 1000` to internal queries that don't face the user but could grow unbounded:
- `snapshot.service.ts:21` (tenants), `:81` (vendors)
- `dispatch.service.ts:325` (activeAssignments)
- `support-chat.service.ts:76` (ticket messages)
- `branches.service.ts:63` (vendor branches)

### 8. XSS Sanitization

**Effort:** ~2 hours
**Files:** Global pipe or individual DTOs

**Action:**
Option A: Add a global sanitization transform pipe that strips HTML tags from string inputs.
Option B: Use `class-sanitizer` decorators on text fields.
Frontend should also escape all user-generated content.

### 9. Pharmacy Audit Log Fix

**Effort:** ~1 hour
**File:** `src/modules/orders/orders.service.ts` or `src/modules/pharmacy/`

**Action:**
The pre-existing test failure indicates audit logs are not created for controlled substance orders. Add audit log creation in the order creation flow when `needsRx` is true.

---

## P3 — Low (Backlog)

### 10. Compliance Model FK Relations

**Effort:** ~30 minutes
**File:** `prisma/schema.prisma`

**Action:**
Add FK relations for AuditLog, ConsentRecord, DataRequest to Tenant model. Consider making tenantId non-nullable.

### 11. Frontend Build-Out

**Effort:** 6-8 weeks
**Files:** `apps/admin-web/`, `apps/customer-web/`

**Action:** See FRONTEND-AUDIT.md for the phased build-out plan covering all 28 backend modules.

### 12. Shared Types Expansion

**Effort:** ~4 hours
**File:** `packages/shared-types/`

**Action:**
Export all response DTO interfaces from the shared-types package so both frontends can import them.

### 13. Socket.IO Client for Customer Web

**Effort:** ~4 hours
**File:** `apps/customer-web/`

**Action:**
Add Socket.IO client for real-time order tracking. Connect to the existing Realtime module.

---

## Verification Checklist

After implementing fixes, run:

```bash
# Full test suite
npx vitest run

# Specifically the audit tests
npx vitest run test/audit/ test/adversarial/

# Expected: 646+ tests, 0 failures (including fixing the pharmacy audit log)
```

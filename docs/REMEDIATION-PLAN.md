# Delivary — Remediation Plan

**Date:** 2026-05-08
**Priority:** Critical → High → Medium → Low

---

## Priority 0 — CRITICAL (Fix Immediately)

### 0.1 Validate JWT Tenant Matches X-Tenant-Slug [S-0]
**Proven by:** `test/adversarial/cross-tenant.e2e-spec.ts:266`
**Issue:** A user authenticated in Tenant A can create resources in Tenant B by sending `X-Tenant-Slug: tenant-b-slug` with their Tenant A JWT. The auth guard does not validate the JWT's `tenantId` against the resolved slug.
**Impact:** Cross-tenant data pollution — any authenticated user can write to any tenant they know the slug for.

**Steps:**
1. In the JWT auth guard (or a new `TenantMatchGuard`), after resolving both the JWT user and the tenant context:
   ```typescript
   if (user.tenantId !== tenantContext.tenantId) {
     throw new ForbiddenException('TENANT_MISMATCH');
   }
   ```
2. Exception: Platform super admins may need cross-tenant access — gate the check on `role !== PLATFORM_SUPER_ADMIN`
3. Update test helpers that use cross-tenant patterns (e.g. SaaS signup creates admin with a specific tenant)
4. Run full test suite: `npx vitest run`

**Estimated effort:** 2 hours

---

## Priority 1 — HIGH (Fix This Week)

### 1.1 Fix Controlled Substance Audit Log [B-1]
**Failing test:** `pharmacy-orders.e2e-spec.ts:347`
**Issue:** When a controlled substance order is created, no audit log entry is created.
**Impact:** Regulatory compliance — pharmacy laws typically require audit trails for controlled substances.

**Steps:**
1. Read `apps/api/src/modules/orders/orders.service.ts` `createFromCart` method
2. After `orderPrescription.create`, add audit log creation for controlled substance orders
3. Inject `ComplianceService` or call `prisma.auditLog.create` directly
4. Verify the existing test passes: `npx vitest run test/pharmacy-orders.e2e-spec.ts`

**Estimated effort:** 30 minutes

---

## Priority 2 — MEDIUM (Fix This Sprint)

### 2.1 Refactor Dispatch `$queryRawUnsafe` to Tagged Templates [S-1]
**File:** `apps/api/src/modules/dispatch/dispatch.service.ts`
**Issue:** PostGIS query uses `$queryRawUnsafe` with dynamic placeholder generation.

**Steps:**
1. Replace `$queryRawUnsafe(query, ...params)` with `$queryRaw` using `Prisma.sql` tagged template
2. Use `Prisma.join(excludeIds)` for the `NOT IN` clause
3. Run dispatch tests: `npx vitest run test/dispatch.e2e-spec.ts`

**Estimated effort:** 1 hour

### 2.2 Add Campaign Cron Idempotency [P-2]
**File:** `apps/api/src/modules/campaigns/campaigns.service.ts`
**Issue:** Campaign execution creates notifications without idempotency. Duplicate runs = duplicate notifications.

**Steps:**
1. Add a `CampaignDelivery` model: `@@unique([campaignId, userId])`
2. Use `createMany` with `skipDuplicates: true` pattern
3. Track progress with `lastProcessedAt` cursor on Campaign model
4. Add test for duplicate execution safety

**Estimated effort:** 2-3 hours

### 2.3 Add Modifier Tenant Validation in Cart [S-2]
**File:** `apps/api/src/modules/cart/cart.service.ts`
**Issue:** Modifier lookup by ID only, no tenant/vendor scoping.

**Steps:**
1. Add `group: { product: { vendorId: dto.vendorId, tenantId } }` to modifier findMany
2. Run cart tests: `npx vitest run test/cart.e2e-spec.ts`

**Estimated effort:** 15 minutes

### 2.4 Validate Empty Broadcast [S-3]
**File:** `apps/api/src/modules/notifications/dto/notification.dto.ts`
**Steps:**
1. Add `@ArrayMinSize(1)` to `userIds` in `BulkNotificationDto`
2. Update test expectation in `untested-endpoints.e2e-spec.ts`

**Estimated effort:** 10 minutes

---

## Priority 3 — LOW (Backlog)

### 3.1 Add FK Constraints to Compliance Models [D-2]
**Models:** `ConsentRecord`, `DataRequest`, `AuditLog`
**Issue:** `tenantId` field exists but no FK to Tenant model.
**Steps:** Add `tenant Tenant? @relation(...)` and run `prisma db push`
**Estimated effort:** 30 minutes

### 3.2 Add Soft-Delete Indexes [P-1]
**Models:** Vendor, VendorBranch, Category, Product, CustomerAddress, User
**Steps:** Add `@@index([tenantId, deletedAt])` to each model, run `prisma db push`
**Estimated effort:** 15 minutes

### 3.3 Document Wallet Accounting Model [D-1]
**Issue:** Wallet is single-entry, not true double-entry bookkeeping.
**Steps:** Either implement counterpart transactions (platform/merchant wallet) or document the limitation and add reconciliation queries.
**Estimated effort:** 4-8 hours (implement) or 1 hour (document)

### 3.4 Add Adversarial Edge Case Tests
**Location:** `test/adversarial/`
**Scenarios:** Race conditions, time-travel, concurrent mutations, Unicode edge cases, boundary values.
**Estimated effort:** 4-6 hours

---

## Completion Criteria

- [ ] All 613 tests pass (including fixed pharmacy audit log test)
- [ ] `$queryRawUnsafe` replaced with tagged templates
- [ ] Campaign cron is idempotent
- [ ] Modifier lookup includes tenant scope
- [ ] Broadcast validates non-empty user list

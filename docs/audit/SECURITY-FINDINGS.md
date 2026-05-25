# Security Findings Report

**Date:** 2026-05-08
**Classification:** Confidential — contains vulnerability details

---

## CRITICAL

### SEC-001: Cross-Tenant Data Creation via Header Manipulation

**Location:** `infrastructure/cls/tenant-context.service.ts` + all services using `requireTenant()`
**Evidence:** `test/adversarial/cross-tenant.e2e-spec.ts` — "FINDING: Tenant A customer CAN add address under Tenant B slug"

**Description:**
The tenant context is derived entirely from the `X-Tenant-Slug` HTTP header. The JWT token contains the user's identity but the auth guard does not validate that the user's `tenantId` matches the tenant resolved from the slug header.

A malicious user with a valid JWT from Tenant A can:
1. Set `X-Tenant-Slug: tenant-b-slug`
2. Create addresses, orders, favorites, or any tenant-scoped resource under Tenant B
3. Potentially read Tenant B data if the user ID exists in both tenants

**Impact:** Complete multi-tenancy isolation bypass. Any authenticated user can create data in any tenant by changing the slug header.

**Fix:**
```typescript
// In JwtAuthGuard or TenantMiddleware:
const jwtTenantId = user.tenantId;
const headerTenantId = tenantContextService.getTenantId();
if (jwtTenantId && headerTenantId && jwtTenantId !== headerTenantId) {
  throw new ForbiddenException('Token tenant does not match request tenant');
}
```

**CVSS Estimate:** 8.1 (High) — authenticated attacker, cross-tenant data manipulation

---

## HIGH

### SEC-002: Admin Bypasses All State Machine Validation

**Location:** `modules/orders/orders.service.ts:293`
**Evidence:** `test/audit/order-state-machine.e2e-spec.ts` — admin override tests

**Description:**
When `isAdmin=true`, the `updateStatus` method skips the `VALID_TRANSITIONS` check entirely. This allows admins to create illegal state transitions like DELIVERED → PENDING or CANCELLED → ACCEPTED.

**Impact:** Data integrity violation. Invalid order states could break downstream processes (dispatch, payments, analytics).

**Fix:** Define `ADMIN_TRANSITIONS` with a broader but still valid set of transitions.

### SEC-003: XSS Payloads Stored Unsanitized

**Location:** All text input fields (address labels, notes, names)
**Evidence:** `test/adversarial/data-edge-cases.e2e-spec.ts` — XSS payload test

**Description:**
The API stores user input as-is without HTML sanitization. Input like `<script>alert("xss")</script>` is stored in the database and returned in API responses.

While the API returns JSON (not HTML), if any frontend renders these values with `v-html` or `innerHTML` without escaping, it becomes an XSS vector.

**Impact:** Stored XSS if frontend doesn't escape. The API should sanitize at the boundary as defense-in-depth.

**Fix:** Add a global sanitization pipe or use a library like `sanitize-html` for text fields.

---

## MEDIUM

### SEC-004: Cart Modifier/Variant Queries Lack Tenant Scoping

**Location:** `modules/cart/cart.service.ts:44` (variant), `modules/cart/cart.service.ts:61` (modifiers)

**Description:**
- ProductVariant lookup: `where: { id: dto.variantId, productId: dto.productId }` — no tenantId or vendorId
- Modifier lookup: `where: { id: { in: modifierIds }, isAvailable: true }` — no scoping at all

**Impact:** LOW in practice (FK chain from cart → vendor provides implicit isolation), but breaks defense-in-depth. A crafted request with a modifier ID from another tenant could theoretically match.

**Fix:** Add `product: { tenantId }` to variant query, add tenantId/vendorId to modifier query.

### SEC-005: Favorites Duplicate Check Missing Tenant Scope

**Location:** `modules/customers/services/favorites.service.ts:29-38`

**Description:**
Uniqueness check for vendor favorites uses `userId_vendorId` compound unique key without tenantId. Since vendorId is globally unique (CUID), this is not exploitable, but it's inconsistent with the tenant-first pattern.

### SEC-006: No Pagination Limit Cap

**Location:** All list endpoint DTOs

**Description:**
The `limit` query parameter has no maximum constraint. `?limit=999999` is accepted on all list endpoints, potentially returning massive result sets.

**Impact:** Potential DoS via large result sets consuming server memory and bandwidth.

**Fix:** Add `@Max(100)` decorator to all limit parameters in DTOs.

---

## LOW

### SEC-007: AuditLog, ConsentRecord, DataRequest Have Nullable TenantId

**Location:** `prisma/schema.prisma` — models AuditLog, ConsentRecord, DataRequest

**Description:**
These compliance models have `tenantId String?` (nullable) with no foreign key to the Tenant model. This means:
1. Records can exist without tenant association
2. No cascade behavior on tenant deletion
3. Compliance data could become orphaned

### SEC-008: Error Messages May Leak Internal Details

**Location:** `AllExceptionsFilter`

**Description:**
Prisma validation errors (e.g., foreign key constraint violations) are caught by the exception filter. In some cases, the error message includes internal model/field names. In production, these should be replaced with generic error messages.

---

## Not Vulnerable (Verified Safe)

| Attack Vector | Status | Evidence |
|---------------|--------|----------|
| SQL Injection | **Safe** | Prisma parameterizes all queries. `$queryRawUnsafe` in dispatch uses `$1, $2` placeholders |
| Password Hash Exposure | **Safe** | All response DTOs use `toDto()` that excludes passwordHash |
| JWT Token Validation | **Safe** | Expired/malformed JWTs are rejected by NestJS JWT module |
| Refresh Token Rotation | **Safe** | Old refresh tokens are invalidated on use |
| Rate Limiting | **Configured** | Throttler is configured (disabled in tests via env var) |
| IDOR (by ID guessing) | **Safe** | All queries include tenantId + userId where applicable |
| Soft-Delete Bypass | **Safe** | All services querying soft-deletable models include `deletedAt: null` |
| Raw SQL Safety | **Safe** | `Prisma.sql` tagged templates in analytics; parameterized `$queryRawUnsafe` in dispatch |

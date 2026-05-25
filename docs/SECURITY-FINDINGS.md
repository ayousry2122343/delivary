# Delivary — Security Findings

**Date:** 2026-05-08
**Classification:** Internal

---

## S-0: Cross-Tenant Data Creation via Header Manipulation [CRITICAL]

**Proven by:** `test/adversarial/cross-tenant.e2e-spec.ts:266`

The tenant context is derived from the `X-Tenant-Slug` HTTP header via `TenantContextService`. The auth guard extracts the user's identity from the JWT but does **not** validate that the JWT's `tenantId` matches the tenant resolved from the slug header.

**Attack:**
1. User authenticates in Tenant A (receives JWT with `tenantId: A`)
2. User sends request with `Authorization: Bearer <Tenant-A-JWT>` + `X-Tenant-Slug: tenant-b-slug`
3. `TenantContextService` resolves Tenant B and sets it as the active context
4. The request proceeds as the Tenant A user but operates in Tenant B's context
5. Write operations (e.g. `POST /customers/me/addresses`) create records in Tenant B

**Verified behavior:** A Tenant A customer can create addresses in Tenant B. The test creates an address with 201 status and cleans it up.

**Why reads are safe but writes are not:** DB-level RLS with `FORCE RLS` correctly scopes read queries to the current tenant (via `SET app.tenant_id`). However, the application-layer `tenantId` (from the slug) is used for `INSERT` operations, creating records in the wrong tenant.

**Fix:** In the auth guard (or a dedicated middleware), after resolving both the JWT and the tenant context, assert:
```typescript
if (user.tenantId !== tenantContext.tenantId) {
  throw new ForbiddenException('TENANT_MISMATCH');
}
```

**Estimated effort:** ~2 hours (guard change + test updates for multi-tenant test helpers that intentionally use cross-tenant patterns).

---

## S-1: `$queryRawUnsafe` in Dispatch Service [MEDIUM]

**File:** `apps/api/src/modules/dispatch/dispatch.service.ts:76`

The nearest-driver PostGIS query uses `$queryRawUnsafe` with dynamically constructed SQL:

```typescript
const excludePlaceholders =
  excludeIds.length > 0
    ? excludeIds.map((_, i) => `$${i + 4}`).join(', ')
    : `''`;

const query = `
  SELECT dp.id, ...
  FROM driver_profiles dp
  WHERE dp."tenantId" = $1
    AND dp.id NOT IN (${excludePlaceholders})
  ...
`;

const rows = await this.prisma.$queryRawUnsafe<NearestDriver[]>(query, ...params);
```

**Current Risk:** LOW — `excludeIds` originate from database lookups (`dispatchAssignment.driverId`), not user input. All values are passed as parameterized arguments. The dynamic part only generates placeholder strings (`$4, $5, $6`).

**Why it matters:** `$queryRawUnsafe` allows arbitrary SQL strings, making it harder to audit for injection. If the function signature changes or new callers are added, the safety analysis must be repeated.

**Fix:** Refactor to use `Prisma.sql` tagged template:
```typescript
const excludeClause = excludeIds.length > 0
  ? Prisma.sql`AND dp.id NOT IN (${Prisma.join(excludeIds)})`
  : Prisma.empty;
```

---

## S-2: Modifier Lookup Without Tenant Isolation [LOW]

**File:** `apps/api/src/modules/cart/cart.service.ts:61`

```typescript
const modifiers = await this.prisma.modifier.findMany({
  where: { id: { in: modifierIds }, isAvailable: true },
});
```

Modifiers are looked up by ID only — no `tenantId` or `vendorId` check. While modifiers are implicitly scoped through the FK chain (`Modifier → ModifierGroup → Product → Vendor → Tenant`), a direct ID lookup bypasses this.

**Impact:** A user who knows a modifier ID from another tenant could include it in their cart item's `modifiersJson`. The cart is still tied to a specific vendor, so the actual order would use the correct vendor's pricing. The risk is data pollution in `modifiersJson` rather than financial impact.

**Fix:** Add a join-through check:
```typescript
const modifiers = await this.prisma.modifier.findMany({
  where: {
    id: { in: modifierIds },
    isAvailable: true,
    group: { product: { vendorId: dto.vendorId, tenantId } },
  },
});
```

---

## S-3: Broadcast Endpoint Accepts Empty User Lists [LOW]

**Endpoint:** `POST /notifications/admin/broadcast`

The broadcast endpoint accepts an empty `userIds` array and returns 201 with `{ count: 0 }`. While not a security vulnerability, it's unexpected behavior — an admin might think they broadcast to everyone when they actually broadcast to no one.

**Fix:** Add validation: `@ArrayMinSize(1)` on the `userIds` field in `BulkNotificationDto`.

---

## Items Verified as Secure

| Item | Detail |
|------|--------|
| Password storage | bcrypt hash via `PasswordService` |
| Password strength | Min 8 chars, letter + digit required |
| `passwordHash` in responses | Excluded from all DTOs (verified `me.controller.ts`) |
| `tokenHash` in responses | Never returned in API responses |
| JWT token rotation | Refresh tokens rotated, replay detection active |
| Suspended user tokens | Refresh rejected with `USER_INACTIVE` |
| Multi-tenant RLS | `FORCE RLS` on all 7 multi-tenant tables |
| `delivary_app` role | `NOSUPERUSER NOBYPASSRLS` |
| Raw SQL in analytics | `Prisma.sql` tagged templates with tenant filtering |
| ID guessability | CUIDs (non-sequential, 25-char random) |
| Rate limiting on OTP | 429 returned on repeat requests within 60s |
| Expired challenge handling | 410 returned for expired OTP |
| Role boundaries | All 120+ endpoints correctly enforce @Roles |
| Auth boundaries | All protected endpoints return 401 without token |

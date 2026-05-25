# Data Integrity & Performance Findings

**Date:** 2026-05-08

---

## Data Integrity Findings

### [MEDIUM] Cart Variant Lookup Lacks Tenant Scoping

**Location:** `modules/cart/cart.service.ts:44`
```typescript
const variant = await this.prisma.productVariant.findFirst({
  where: { id: dto.variantId, productId: dto.productId },
});
```
**Issue:** No tenantId or vendorId in the WHERE clause. The query only checks variant ID + product ID.
**Impact:** LOW in practice — variants are FK-chained to products which are tenant-scoped. But a crafted request with a known variant ID from another tenant could theoretically match if the product ID also exists in the target tenant.
**Fix:** Add `product: { tenantId }` to the where clause.

### [MEDIUM] Cart Modifier Lookup Lacks Any Scoping

**Location:** `modules/cart/cart.service.ts:61`
```typescript
const modifiers = await this.prisma.modifier.findMany({
  where: { id: { in: modifierIds }, isAvailable: true },
});
```
**Issue:** Modifiers are looked up purely by ID and availability. No tenant, vendor, or product scoping.
**Impact:** A modifier ID from another tenant could match. Since modifier IDs are CUIDs (not guessable), exploitation requires knowledge of cross-tenant modifier IDs.
**Fix:** Add `group: { product: { tenantId } }` to the where clause.

### [LOW] AuditLog, ConsentRecord, DataRequest — Nullable TenantId, No FK

**Location:** `prisma/schema.prisma` — lines 1337, 1363, 1393
**Issue:** These compliance models have `tenantId String?` (nullable) without a foreign key relation to Tenant. Records can exist without tenant association and won't cascade on tenant deletion.
**Impact:** Orphaned compliance records after tenant deletion. May also allow null-tenant queries to leak data across tenants.
**Fix:** Add FK relation `tenant Tenant? @relation(...)` and consider making tenantId non-nullable for records that should always be tenant-scoped.

### [LOW] Compliance GDPR Erasure Cascades to Related Data

**Location:** `modules/compliance/compliance.service.ts:161`
**Issue:** The GDPR erasure function sets `deletedAt: new Date()` on the user and related data. However, it relies on the soft-delete pattern — if any service forgets to check `deletedAt: null`, erased data could still be queried.
**Impact:** Potential GDPR compliance violation if erased data surfaces in queries.
**Fix:** Audit all queries on User model to ensure deletedAt filter is present.

### Soft-Delete Filtering — Verified Safe

All services querying soft-deletable models correctly include `deletedAt: null`:
- `vendors.service.ts` — all findFirst/findMany include deletedAt: null
- `products.service.ts` — all queries include deletedAt: null
- `categories.service.ts` — all queries include deletedAt: null
- `addresses.service.ts` — all queries include deletedAt: null
- `search.service.ts` — all vendor/product queries include deletedAt: null
- `snapshot.service.ts` — tenant and vendor queries include deletedAt: null

### Cascade Delete Configuration — Verified Correct

| Relationship | Strategy | Assessment |
|-------------|----------|------------|
| Tenant → Vendor | Cascade | Correct — tenant owns vendors |
| Vendor → VendorBranch | Cascade | Correct — vendor owns branches |
| Vendor → Category | Cascade | Correct — vendor owns categories |
| Product → ProductImage/Variant/ModifierGroup | Cascade | Correct — product owns children |
| Order → OrderItem/StatusHistory | Via OrderItem.orderId FK | Correct |
| User → RefreshToken/DeviceToken | Cascade | Correct — user owns tokens |
| User → CustomerAddress/Favorite | Cascade | Correct — user owns data |
| Order → User | Restrict | Correct — don't delete users with orders |
| Prescription → User | Restrict | Correct — don't delete users with prescriptions |
| SupportTicket → User (creator) | Restrict | Correct — preserve ticket history |

### Financial Precision — Verified Correct

| Model | Field | Type | Assessment |
|-------|-------|------|------------|
| Order | subtotal, deliveryFee, discount, tax, total | Decimal(10,2) | Correct for order amounts |
| OrderItem | unitPrice, totalPrice | Decimal(10,2) | Consistent |
| Product | basePrice, salePrice | Decimal(10,2) | Consistent |
| WalletAccount | balance | Decimal(12,2) | Higher precision for cumulative balances |
| WalletTransaction | amount, balanceBefore, balanceAfter | Decimal(12,2) | Consistent with wallet |
| Modifier | priceAdjustment | Decimal(10,2) | Consistent |
| DeliveryZone | baseDeliveryFee, surgeMultiplier | Decimal(10,2) | Correct |

---

## Performance Findings

### [HIGH] N+1 Queries in Analytics Snapshot Cron

**Location:** `modules/analytics/snapshot.service.ts:86-98`
```typescript
for (const vendor of vendors) {
  const vAgg = await this.queryAggregates(tenantId, dayStart, dayEnd, vendor.id);
  const vTop = await this.queryTopProducts(tenantId, dayStart, dayEnd, vendor.id);
  await this.prisma.dailyAnalyticsSnapshot.upsert({ ... });
}
```
**Issue:** For each tenant, queries all vendors, then makes 3 DB calls per vendor (aggregate, top products, upsert).
**Impact:** For a tenant with 100 vendors, this is 300+ queries. At scale with many tenants, the 2 AM cron could take minutes.
**Fix:** Rewrite aggregates as a single GROUP BY vendorId query. Use `createMany`/`upsert` batch operations.

### [HIGH] Campaign Execution Not Idempotent

**Location:** `modules/campaigns/campaigns.service.ts:213-229`
```typescript
const campaigns = await this.prisma.campaign.findMany({
  where: { status: CampaignStatus.SCHEDULED, scheduledAt: { lte: now } },
});
for (const campaign of campaigns) {
  await this.tenantCtx.runWithTenant(campaign.tenantId, async () => {
    await this.send(campaign.id);
  });
}
```
**Issue:** The `send()` method changes status to SENT, but if the server crashes between the findMany and the status update, restarting will re-send already-processed campaigns.
**Impact:** Duplicate notifications/emails to users.
**Fix:** Update status to `PROCESSING` atomically before sending:
```typescript
const [campaign] = await this.prisma.$transaction([
  this.prisma.campaign.updateMany({
    where: { status: 'SCHEDULED', scheduledAt: { lte: now } },
    data: { status: 'PROCESSING' },
  }),
]);
```

### [HIGH] Driver Daily Stats — N+1 Pattern

**Location:** `modules/analytics/snapshot.service.ts:269-282`
```typescript
for (const row of rows) {
  await this.prisma.driverDailyStats.upsert({ ... });
}
```
**Issue:** Individual upsert for each driver stats row.
**Fix:** Use `$transaction` with batched upserts or `createMany` with conflict handling.

### [MEDIUM] ~30 Unbounded findMany Calls

Services with findMany that have no `take`/`limit`:

| Service | Method | Risk |
|---------|--------|------|
| `countries.service.ts:10` | findMany countries | LOW — small dataset |
| `cities.service.ts:10` | findMany cities | LOW — small dataset |
| `favorites.service.ts:55` | listByUser | LOW — per-user |
| `documents.service.ts:73,81` | driver documents | LOW — per-driver |
| `vehicles.service.ts:70` | driver vehicles | LOW — per-driver |
| `branches.service.ts:63` | vendor branches | MEDIUM — could grow |
| `dispatch.service.ts:103` | previousAttempts | LOW — per-order |
| `dispatch.service.ts:325` | activeAssignments | MEDIUM — could grow |
| `support-chat.service.ts:76` | ticket messages | MEDIUM — could grow |
| `snapshot.service.ts:21` | all tenants | MEDIUM — grows with platform |
| `snapshot.service.ts:81` | all vendors per tenant | HIGH — could be 100s |
| `campaigns.service.ts:216` | scheduled campaigns | LOW — filtered by status |

**Fix:** Add `take: 1000` safety caps on internal queries and proper pagination on public APIs.

### Index Coverage — Verified Good

All major query patterns have matching composite indexes. Notable coverage:
- Order: 4 composite indexes on tenantId + (userId, vendorId, status, createdAt)
- Vendor: indexes on tenantId + (status, type, slug)
- Product: indexes on tenantId + (vendorId, categoryId, status)
- PaymentTransaction: index on tenantId + (orderId, userId)
- Notification: index on tenantId + (userId+isRead, createdAt)
- DispatchAssignment: index on tenantId + orderId

### Redis Usage — Correctly Configured

Redis is used for:
- Geography geo-cache (delivery zone lookups)
- Rate limiting (Throttler)
- Session/token caching

No cache invalidation issues identified in the current codebase.

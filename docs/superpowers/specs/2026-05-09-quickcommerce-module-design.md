# QuickCommerce Module Design — Phase 8, Sub-project 2

## Overview

QuickCommerce enables express delivery (< 30 minutes) with dark store inventory management and rider pooling for the Delivary platform. Single NestJS module at `src/modules/quick-commerce/` with four sub-services.

## Schema Changes

### Modified Models

**DeliveryZone** — express zone configuration:

```prisma
// Add to existing DeliveryZone model
isExpressEnabled    Boolean  @default(false)
expressMaxRadiusKm Decimal? @db.Decimal(8, 2)  // max express delivery radius in km
expressFeeOverride Decimal? @db.Decimal(10, 2)  // overrides branch surcharge if set
```

**VendorBranch** — express branch settings:

```prisma
// Add to existing VendorBranch model
isExpressEnabled    Boolean  @default(false)
expressDeliveryMins Int      @default(30)       // SLA target in minutes
expressSurcharge    Decimal? @db.Decimal(10, 2) // added to delivery fee for express
```

**Order** — express tracking fields:

```prisma
// Add to existing Order model
isExpress           Boolean  @default(false)
expressSurcharge    Decimal? @db.Decimal(10, 2)
expressDeadlineAt   DateTime?
isExpressOnTime     Boolean?
```

**ProductAvailability** — inventory management extensions:

```prisma
// Add to existing ProductAvailability model
reservedQty       Int       @default(0)
lowStockThreshold Int?
lastAuditedAt     DateTime?
```

**DispatchAssignment** — batch link:

```prisma
// Add to existing DispatchAssignment model
batchId String?
batch   RiderBatch? @relation(fields: [batchId], references: [id], onDelete: SetNull)
```

### New Enums

```prisma
enum AdjustmentType {
  RECEIVE
  WRITE_OFF
  RESERVATION
  RELEASE
  AUDIT_CORRECTION
}

enum BatchStatus {
  PENDING
  ASSIGNED
  IN_PROGRESS
  COMPLETED
  CANCELLED
}
```

### New Models

**InventoryAdjustment** — audit trail for all stock changes:

```prisma
model InventoryAdjustment {
  id                    String         @id @default(cuid())
  tenantId              String
  productAvailabilityId String
  type                  AdjustmentType
  quantityChange        Int            // +N for receive, -N for write-off/reservation
  quantityBefore        Int
  quantityAfter         Int
  reason                String?
  referenceId           String?        // orderId for reservations/releases
  performedBy           String?        // userId
  createdAt             DateTime       @default(now())

  productAvailability ProductAvailability @relation(fields: [productAvailabilityId], references: [id], onDelete: Cascade)

  @@index([tenantId, productAvailabilityId])
  @@index([tenantId, createdAt])
  @@index([referenceId])
  @@map("inventory_adjustments")
}
```

**RiderBatch** — groups express orders for a single driver:

```prisma
model RiderBatch {
  id          String      @id @default(cuid())
  tenantId    String
  driverId    String?
  zoneId      String
  status      BatchStatus @default(PENDING)
  maxOrders   Int         @default(3)
  routeJson   Json?       // ordered delivery stops [{orderId, lat, lng, sequence}]
  assignedAt  DateTime?
  completedAt DateTime?
  createdAt   DateTime    @default(now())
  updatedAt   DateTime    @updatedAt

  driver      DriverProfile? @relation(fields: [driverId], references: [id], onDelete: SetNull)
  zone        DeliveryZone   @relation(fields: [zoneId], references: [id], onDelete: Restrict)
  assignments DispatchAssignment[]

  @@index([tenantId, status])
  @@index([tenantId, zoneId, status])
  @@map("rider_batches")
}
```

### Relation Updates

- `ProductAvailability` gains `adjustments InventoryAdjustment[]`
- `DriverProfile` gains `batches RiderBatch[]`
- `DeliveryZone` gains `batches RiderBatch[]`

## Module Structure

```
src/modules/quick-commerce/
├── quick-commerce.module.ts
├── quick-commerce.controller.ts
├── services/
│   ├── express-config.service.ts
│   ├── inventory.service.ts
│   ├── batch-dispatch.service.ts
│   └── express-sla.service.ts
└── dto/
    ├── express-config.dto.ts
    ├── inventory.dto.ts
    └── batch-dispatch.dto.ts
```

## Service Design

### ExpressConfigService

Manages express settings on zones and branches.

**Methods:**

- `updateZoneExpressConfig(zoneId, dto)` — enable/disable express on a delivery zone, set max radius and fee override. TENANT_ADMIN only.
- `updateBranchExpressConfig(branchId, dto)` — enable/disable express on a branch, set delivery time SLA and surcharge. VENDOR_OWNER only. Validates branch's zone is express-enabled.
- `getExpressZones(cityId)` — list all express-enabled zones for a city.
- `checkExpressEligibility(branchId, customerLat, customerLng)` — returns `{ eligible: boolean, reason?: string, surcharge?: number, estimatedMins?: number }`. Checks: branch express-enabled, branch's zone express-enabled, customer within zone, distance within expressMaxRadiusKm.

### InventoryService

Real-time stock management with reservation tracking.

**Methods:**

- `getStock(branchId, productId?)` — returns stock levels. Available qty = `stockQty - reservedQty`. Filterable by product.
- `receiveStock(branchId, productId, qty, performedBy)` — add stock from shipment. Creates RECEIVE adjustment. VENDOR_STAFF / VENDOR_OWNER.
- `writeOff(branchId, productId, qty, reason, performedBy)` — remove damaged/expired stock. Creates WRITE_OFF adjustment. VENDOR_STAFF / VENDOR_OWNER.
- `reserveStock(branchId, items: {productId, qty}[])` — atomic reservation during order creation. Uses Prisma `$transaction` to prevent oversell. Creates RESERVATION adjustments. Throws `BadRequestException` if insufficient available stock for any item.
- `releaseStock(branchId, items: {productId, qty}[], orderId)` — release reserved stock on order cancellation. Creates RELEASE adjustments.
- `auditStock(branchId, productId, actualQty, performedBy)` — physical count correction. Sets stockQty to actualQty, resets reservedQty, creates AUDIT_CORRECTION adjustment. VENDOR_OWNER only.
- `getLowStockItems(branchId?)` — items where `(stockQty - reservedQty) <= lowStockThreshold`. VENDOR_OWNER / TENANT_ADMIN.

**Cron job:** `@Cron('0 8 * * *')` — daily 8 AM low-stock digest. Finds all items below threshold across express-enabled branches, groups by branch, sends notification to VENDOR_OWNER.

### BatchDispatchService

Groups nearby express orders for batch delivery.

**Methods:**

- `findOrCreateBatch(orderId, zoneId)` — finds a PENDING batch in the same zone with fewer than maxOrders, or creates a new one. Adds order's dispatch assignment to the batch.
- `assignBatch(batchId)` — optimizes route, finds nearest available driver in the zone (reuses `DispatchService.findNearestDrivers`), creates DispatchAssignment records for each order with shared batchId. Offers batch to driver with 30s timeout.
- `driverRespondBatch(driverUserId, batchId, accept)` — driver accepts or rejects entire batch. On accept: batch → IN_PROGRESS, set driverId on all orders, mark driver BUSY. On reject: retry with next driver (max 5 attempts).
- `completeBatchOrder(batchId, orderId)` — marks individual order as delivered within batch. When all orders delivered, batch → COMPLETED.
- `optimizeRoute(batchId)` — nearest-neighbor ordering from branch location. Updates routeJson with ordered stops.
- `getMyBatch(driverUserId)` — returns driver's current active batch (ASSIGNED or IN_PROGRESS).

**Auto-assign trigger:** Batches auto-assign when either condition is met (whichever comes first):
1. Batch reaches maxOrders (default 3) — assign immediately
2. 2-minute collection window expires — assign with whatever orders are in the batch

Implemented via `setTimeout` on batch creation (2-min window) that checks if batch is still PENDING and assigns it. Safety net: a `@Cron('*/1 * * * *')` every minute finds any PENDING batches older than 5 minutes and force-assigns them (handles edge case where setTimeout was lost due to restart).

### ExpressSlaService

SLA deadline tracking and breach detection.

**Methods:**

- `setDeadline(orderId)` — called when order status transitions to ACCEPTED. Sets `expressDeadlineAt = now() + branch.expressDeliveryMins minutes`.
- `checkSla(orderId)` — called when order status transitions to DELIVERED. If `deliveredAt > expressDeadlineAt`: sets `isExpressOnTime = false`, creates notification to TENANT_ADMIN, logs `SLA_BREACH` to audit. Otherwise sets `isExpressOnTime = true`.
- `getSlaReport(tenantId, from, to)` — returns `{ totalExpress, onTime, late, complianceRate }` for date range.
- `getLateOrders(tenantId, from, to, page, limit)` — paginated list of late express orders with details.

## API Endpoints

### Express Config — `/quick-commerce/express`

| Method | Path | Role | Description |
|--------|------|------|-------------|
| PATCH | `/zones/:zoneId` | TENANT_ADMIN | Enable/configure express on zone |
| GET | `/zones?cityId=` | TENANT_ADMIN | List express-enabled zones |
| PATCH | `/branches/:branchId` | VENDOR_OWNER | Configure branch express settings |
| GET | `/check-eligibility?branchId&lat&lng` | CUSTOMER | Check express availability |

### Inventory — `/quick-commerce/inventory`

| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | `/branches/:branchId/stock` | VENDOR_OWNER, VENDOR_STAFF | Stock levels (paginated) |
| GET | `/branches/:branchId/stock/:productId` | VENDOR_OWNER, VENDOR_STAFF | Single product stock |
| POST | `/branches/:branchId/receive` | VENDOR_STAFF, VENDOR_OWNER | Receive stock shipment |
| POST | `/branches/:branchId/write-off` | VENDOR_STAFF, VENDOR_OWNER | Write off stock |
| POST | `/branches/:branchId/audit` | VENDOR_OWNER | Physical count correction |
| GET | `/branches/:branchId/low-stock` | VENDOR_OWNER | Items below threshold |
| GET | `/adjustments` | TENANT_ADMIN | Adjustment history (query: branchId, productId, type, dateRange) |

### Batch Dispatch — `/quick-commerce/batches`

| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | `/` | TENANT_ADMIN | List batches (query: status, zoneId, dateRange) |
| GET | `/:batchId` | TENANT_ADMIN, DRIVER | Batch details with orders |
| POST | `/:batchId/respond` | DRIVER | Accept/reject batch |
| POST | `/:batchId/orders/:orderId/complete` | DRIVER | Mark order delivered in batch |
| GET | `/my-batch` | DRIVER | Current active batch |

### SLA Reports — `/quick-commerce/sla`

| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | `/report?from&to` | TENANT_ADMIN | SLA compliance report |
| GET | `/late-orders?from&to&page&limit` | TENANT_ADMIN | Paginated late orders |

## Integration with Existing Modules

### How QuickCommerce hooks into existing flows

The QuickCommerce module exports a `QuickCommerceHooksService` that OrdersService calls at key lifecycle points. This avoids circular dependencies — OrdersModule imports QuickCommerceModule, not vice versa.

```typescript
// Exported by QuickCommerceModule
interface QuickCommerceHooks {
  onExpressOrderCreated(orderId: string, branchId: string, items: {productId: string, qty: number}[], zoneId: string): Promise<void>;
  onOrderCancelled(orderId: string, branchId: string, items: {productId: string, qty: number}[]): Promise<void>;
  onOrderAccepted(orderId: string): Promise<void>;
  onOrderDelivered(orderId: string): Promise<void>;
}
```

| Lifecycle Event | Caller | QuickCommerce Action |
|----------------|--------|---------------------|
| Express order created | OrdersService.createFromCart | reserveStock + findOrCreateBatch |
| Order cancelled | OrdersService.updateStatus | releaseStock + remove from batch |
| Order accepted | OrdersService.updateStatus | setDeadline (SLA) |
| Order delivered | OrdersService.updateStatus | checkSla + completeBatchOrder |

### Module dependencies

- **QuickCommerceModule imports**: GeographyModule (zone queries), NotificationsModule (alerts)
- **OrdersModule imports**: QuickCommerceModule (hooks service)
- **DispatchModule**: No import needed — BatchDispatchService uses PrismaService directly and reuses the PostGIS nearest-driver SQL pattern

### Changes to existing services

**OrdersService.createFromCart** — add after cart validation:
1. If `dto.isExpress`: call `expressConfigService.checkExpressEligibility(branchId, customerLat, customerLng)` — fail if not eligible
2. Add `expressSurcharge` to delivery fee calculation
3. After order creation: call `quickCommerceHooks.onExpressOrderCreated()`

**OrdersService.updateStatus** — add hooks:
1. On transition to CANCELLED (if isExpress): call `quickCommerceHooks.onOrderCancelled()`
2. On transition to ACCEPTED (if isExpress): call `quickCommerceHooks.onOrderAccepted()`
3. On transition to DELIVERED (if isExpress): call `quickCommerceHooks.onOrderDelivered()`

## Error Handling

| Scenario | Behavior |
|----------|----------|
| Insufficient stock during express order | 400 BadRequest with list of unavailable items and their available quantities |
| Branch not express-enabled | 400 BadRequest "Branch does not support express delivery" |
| Customer outside express zone | 400 BadRequest "Express delivery not available at this location" |
| No driver available for batch | Batch stays ASSIGNED, retries up to 5 times. After max attempts: notify TENANT_ADMIN "No driver available for batch" |
| Order cancelled mid-batch | Release stock, remove dispatch from batch. If batch has 0 remaining orders, cancel batch |
| Batch timeout (PENDING > 5 min) | Cron safety net force-assigns stale batches with whatever orders they have, even if just 1 |
| Concurrent stock reservation | Prisma $transaction with row-level locking prevents oversell |
| Stock goes negative after audit | auditStock resets to actual count, logs AUDIT_CORRECTION. If reservedQty > new stockQty, flag for manual review |

## Testing Strategy

~25-30 e2e tests across 4 test files:

### `express-config.e2e-spec.ts` (~6 tests)
- Enable express on a zone
- Configure branch express settings
- Reject branch express when zone not express-enabled
- List express zones by city
- Check eligibility — eligible case
- Check eligibility — customer outside zone

### `inventory.e2e-spec.ts` (~8 tests)
- Receive stock increases quantity
- Write off decreases quantity
- Reserve stock for order (success)
- Reserve stock — insufficient quantity fails
- Release stock on cancellation
- Audit stock correction
- Low-stock items query
- Adjustment history query

### `batch-dispatch.e2e-spec.ts` (~7 tests)
- Create batch for express order
- Second order joins existing batch
- Batch auto-assigns when full (maxOrders reached)
- Driver accepts batch — all orders assigned
- Driver rejects batch — retry with next driver
- Complete individual order in batch
- Complete last order completes batch

### `express-sla.e2e-spec.ts` (~5 tests)
- Set deadline on order acceptance
- On-time delivery sets isExpressOnTime = true
- Late delivery sets isExpressOnTime = false and notifies admin
- SLA compliance report
- Late orders list with pagination

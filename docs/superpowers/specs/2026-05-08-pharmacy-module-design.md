# Pharmacy Module Design Spec

## Overview

Standalone pharmacy module for the Delivary platform enabling prescription-based ordering. Customers upload prescriptions, pharmacists (VENDOR_OWNER/VENDOR_STAFF) verify them, and TENANT_ADMINs oversee controlled substance reporting. Prescriptions are independent, reusable entities with no expiry — a verified prescription can be used across multiple orders.

## Data Models

### New Enums

```prisma
enum PrescriptionStatus {
  PENDING_VERIFICATION
  VERIFIED
  REJECTED
}

enum ControlledSubstanceSchedule {
  NONE
  SCHEDULE_II
  SCHEDULE_III
  SCHEDULE_IV
  SCHEDULE_V
}
```

### New Models

```prisma
model Prescription {
  id              String               @id @default(cuid())
  tenantId        String
  customerId      String
  vendorId        String
  status          PrescriptionStatus   @default(PENDING_VERIFICATION)
  doctorName      String?
  patientName     String
  notes           String?
  rejectionReason String?
  rejectionCount  Int                  @default(0)
  verifiedAt      DateTime?
  verifiedBy      String?
  createdAt       DateTime             @default(now())
  updatedAt       DateTime             @updatedAt

  customer        User                 @relation("CustomerPrescriptions", fields: [customerId], references: [id], onDelete: Restrict)
  verifier        User?                @relation("PrescriptionVerifier", fields: [verifiedBy], references: [id], onDelete: SetNull)
  vendor          Vendor               @relation(fields: [vendorId], references: [id], onDelete: Restrict)
  images          PrescriptionImage[]
  orderLinks      OrderPrescription[]

  @@index([tenantId, customerId])
  @@index([tenantId, vendorId, status])
  @@map("prescriptions")
}

model PrescriptionImage {
  id              String       @id @default(cuid())
  prescriptionId  String
  url             String
  sortOrder       Int          @default(0)
  createdAt       DateTime     @default(now())

  prescription    Prescription @relation(fields: [prescriptionId], references: [id], onDelete: Cascade)

  @@index([prescriptionId])
  @@map("prescription_images")
}

model OrderPrescription {
  id              String       @id @default(cuid())
  orderId         String
  prescriptionId  String

  order           Order        @relation(fields: [orderId], references: [id], onDelete: Cascade)
  prescription    Prescription @relation(fields: [prescriptionId], references: [id], onDelete: Restrict)

  @@unique([orderId, prescriptionId])
  @@map("order_prescriptions")
}
```

### Existing Model Changes

**Product** — add two fields:
```prisma
prescriptionRequired          Boolean                      @default(false)
controlledSubstanceSchedule   ControlledSubstanceSchedule  @default(NONE)
```

**Order** — add relation:
```prisma
prescriptions   OrderPrescription[]
```

**OrderStatus enum** — add value:
```prisma
PENDING_RX_VERIFICATION   // between PENDING and ACCEPTED
```

**User** — add relations:
```prisma
prescriptions          Prescription[]  @relation("CustomerPrescriptions")
verifiedPrescriptions  Prescription[]  @relation("PrescriptionVerifier")
```

**Vendor** — add relation:
```prisma
prescriptions   Prescription[]
```

## API Endpoints

### Prescription Management

| Method | Path | Role | Description |
|--------|------|------|-------------|
| POST | `/pharmacy/prescriptions` | CUSTOMER | Upload new prescription (images + metadata) |
| GET | `/pharmacy/prescriptions` | CUSTOMER, VENDOR_OWNER, VENDOR_STAFF | List prescriptions (customer sees own, pharmacist sees pending for vendor) |
| GET | `/pharmacy/prescriptions/:id` | CUSTOMER, VENDOR_OWNER, VENDOR_STAFF, TENANT_ADMIN | Get prescription details |
| PATCH | `/pharmacy/prescriptions/:id/resubmit` | CUSTOMER | Resubmit rejected prescription (max 3 rejections) |
| POST | `/pharmacy/prescriptions/:id/verify` | VENDOR_OWNER, VENDOR_STAFF | Verify prescription |
| POST | `/pharmacy/prescriptions/:id/reject` | VENDOR_OWNER, VENDOR_STAFF | Reject prescription (with reason) |

### Order Rx Verification

| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | `/pharmacy/orders/pending-verification` | VENDOR_OWNER, VENDOR_STAFF | List orders awaiting Rx verification |
| POST | `/pharmacy/orders/:id/approve-rx` | VENDOR_OWNER, VENDOR_STAFF | Approve order after Rx review → ACCEPTED |
| POST | `/pharmacy/orders/:id/reject-rx` | VENDOR_OWNER, VENDOR_STAFF | Reject order Rx → order cancelled |

### Admin

| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | `/pharmacy/admin/prescriptions` | TENANT_ADMIN | List all prescriptions (paginated, filterable) |
| GET | `/pharmacy/admin/controlled-report` | TENANT_ADMIN | Controlled substance orders report |

## Business Logic

### Prescription Verification Flow

```
PENDING_VERIFICATION → VERIFIED    (pharmacist approves)
PENDING_VERIFICATION → REJECTED    (pharmacist rejects with reason)
REJECTED → PENDING_VERIFICATION    (customer resubmits, rejectionCount < 3)
```

- `rejectionCount` increments on each rejection
- At 3 rejections, resubmission is blocked (400 error)
- Resubmit resets status to `PENDING_VERIFICATION` and clears `rejectionReason`
- Customer can update images during resubmission

### Order Creation Integration

When a customer creates an order containing products with `prescriptionRequired: true`:

1. Request must include `prescriptionId` — 400 if missing
2. Prescription must have `status: VERIFIED` — 400 if not verified
3. System creates `OrderPrescription` join record
4. Order starts as `PENDING_RX_VERIFICATION` instead of `PENDING`
5. Pharmacist reviews that prescription matches ordered products, then approves or rejects

For orders with only normal products (no prescription required), the existing flow is unchanged — order starts as `PENDING`.

### Controlled Substance Rules

- Products with `controlledSubstanceSchedule != NONE` implicitly have `prescriptionRequired: true`
- When pharmacist verifies/rejects a prescription for controlled substances, an audit log entry is created via `PrismaService.logAudit()`
- When pharmacist approves/rejects order Rx containing controlled substances, additional audit log entry
- The controlled report endpoint aggregates: order count, product details, schedule level, pharmacist who verified, timestamps
- Report supports date range filtering via `startDate` and `endDate` query params

### Pharmacist Scope

Pharmacists (VENDOR_OWNER/VENDOR_STAFF) only see prescriptions uploaded to their vendor (via `vendorId` on Prescription model). The pharmacist's vendor is resolved via `ownerId` on the Vendor model, matching the existing pattern where vendorId is looked up from DB, not JWT.

## File Structure

```
src/modules/pharmacy/
├── pharmacy.module.ts
├── pharmacy.controller.ts
├── services/
│   ├── prescriptions.service.ts
│   ├── pharmacy-orders.service.ts
│   └── pharmacy-admin.service.ts
└── dto/
    ├── prescription.dto.ts
    └── pharmacy-order.dto.ts
```

## Module Dependencies

- `PharmacyModule` exports `PrescriptionsService` so `OrdersModule` can validate prescriptions during order creation
- `OrdersModule` imports `PharmacyModule`
- `PharmacyModule` injects `PrismaService` and `TenantContextService` (available globally)
- `PharmacyModule` registered in `AppModule`

## Changes to Existing Modules

1. **Orders** — `orders.service.ts` `create()`: check if cart contains prescription-required products, validate prescription, create `OrderPrescription`, set initial status to `PENDING_RX_VERIFICATION`
2. **Prisma Schema** — new models + fields on Product, Order, OrderStatus, User
3. **AppModule** — register `PharmacyModule`

## Testing Plan

### Prescription Lifecycle (~12 tests)
- Customer uploads prescription with images
- Customer lists own prescriptions (filtered by status)
- Customer gets prescription details
- Pharmacist lists pending prescriptions (vendor-scoped)
- Pharmacist verifies prescription → status VERIFIED
- Pharmacist rejects prescription → status REJECTED with reason
- Customer resubmits rejected prescription → back to PENDING
- Resubmit after 3 rejections → 400 error
- Non-CUSTOMER cannot upload
- Non-pharmacist cannot verify/reject
- Upload without images → 400
- Upload with patient name missing → 400

### Order Rx Flow (~8 tests)
- Create order with prescription-required product + valid prescription → PENDING_RX_VERIFICATION
- Create order with prescription-required product without prescription → 400
- Create order with controlled substance + valid prescription → created + audit log
- Pharmacist approves order Rx → ACCEPTED
- Pharmacist rejects order Rx → cancelled
- Non-pharmacist cannot approve/reject order Rx
- Create order with normal products → PENDING (no Rx check)
- Create order with unverified prescription → 400

### Admin & Reporting (~5 tests)
- TENANT_ADMIN lists all prescriptions (paginated)
- TENANT_ADMIN gets controlled substance report
- Non-admin cannot access admin endpoints
- Report filters by date range
- Report includes correct controlled substance details

**Total: ~25 e2e tests**

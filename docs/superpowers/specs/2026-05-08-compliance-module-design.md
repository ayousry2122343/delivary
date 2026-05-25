# Compliance Module — Design Spec

**Date:** 2026-05-08
**Phase:** 7 (Compliance, Analytics, Support, Marketing)
**Sub-project:** Compliance
**Approach:** Prisma Middleware (Approach A)

---

## Overview

Add a Compliance module to the Delivary platform covering three capabilities:

1. **Audit Log** — automatic write-operation logging via Prisma middleware
2. **GDPR** — user data export (right to portability) and anonymization (right to erasure)
3. **Consent/T&C Tracking** — record and revoke user consent by type and version

---

## 1. Prisma Schema Additions

### 1.1 AuditLog

```prisma
enum AuditAction {
  CREATE
  UPDATE
  DELETE
}

model AuditLog {
  id          String      @id @default(cuid())
  tenantId    String?
  entityType  String      // Prisma model name: "Order", "User", "Vendor", etc.
  entityId    String
  action      AuditAction
  performedBy String?     // userId from CLS context
  ipAddress   String?
  userAgent   String?
  metadata    Json        @default("{}")
  createdAt   DateTime    @default(now())

  @@index([tenantId, entityType, entityId])
  @@index([tenantId, performedBy])
  @@index([tenantId, createdAt])
  @@map("audit_logs")
}
```

### 1.2 ConsentRecord

```prisma
enum ConsentType {
  TERMS_OF_SERVICE
  PRIVACY_POLICY
  MARKETING_EMAILS
  PUSH_NOTIFICATIONS
  DATA_PROCESSING
}

model ConsentRecord {
  id          String      @id @default(cuid())
  tenantId    String?
  userId      String
  type        ConsentType
  version     String      // "v1.0", "v2.1"
  acceptedAt  DateTime    @default(now())
  revokedAt   DateTime?
  ipAddress   String?
  userAgent   String?

  user        User        @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, type])
  @@index([tenantId, type])
  @@map("consent_records")
}
```

### 1.3 DataRequest

```prisma
enum DataRequestType {
  EXPORT
  DELETION
}

enum DataRequestStatus {
  PENDING
  PROCESSING
  COMPLETED
  FAILED
}

model DataRequest {
  id            String            @id @default(cuid())
  tenantId      String?
  userId        String
  type          DataRequestType
  status        DataRequestStatus @default(PENDING)
  requestedAt   DateTime          @default(now())
  processedAt   DateTime?
  completedAt   DateTime?
  resultUrl     String?           // reserved for future file-based export
  errorMessage  String?
  processedBy   String?           // admin userId who processed it

  user          User              @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([tenantId, userId])
  @@index([tenantId, status])
  @@map("data_requests")
}
```

### 1.4 User Model Additions

Add two new relations to the existing `User` model:

```prisma
consentRecords ConsentRecord[]
dataRequests   DataRequest[]
```

---

## 2. Module Architecture

### 2.1 File Structure

```
modules/compliance/
├── compliance.module.ts
├── compliance.controller.ts
├── compliance.service.ts        # GDPR: export, anonymize, data request management
├── audit.service.ts             # Audit log queries
├── consent.service.ts           # T&C acceptance and revocation
└── dto/
    ├── audit.dto.ts
    ├── consent.dto.ts
    └── data-request.dto.ts
```

### 2.2 Dependencies

- `PrismaModule` — database access
- `AppClsModule` — CLS context for tenantId, userId, IP, user-agent

No cross-module service imports. The audit middleware lives in `PrismaService` and reads from CLS.

---

## 3. CLS Extension

Extend `TenantContextService` with new getters/setters:

```typescript
getUserId(): string | null
setUserId(userId: string): void
getIpAddress(): string | null
setIpAddress(ip: string): void
getUserAgent(): string | null
setUserAgent(ua: string): void
```

### 3.1 AuditContextInterceptor

A new global `NestInterceptor` registered in `CommonModule`:

1. Runs after `JwtAuthGuard` on every request
2. Extracts `userId` from the JWT payload on the request object
3. Extracts `ip` from `request.ip`, `user-agent` from headers
4. Stores all three values in the CLS context via `TenantContextService`

This makes actor identity available to the Prisma middleware without passing parameters through every service method.

---

## 4. Prisma Audit Middleware

Registered in `PrismaService.onModuleInit()`.

### 4.1 Behavior

- Intercepts `create`, `update`, `delete` operations on all models
- Skips `AuditLog` model writes (prevents recursion)
- Skips bulk operations (`createMany`, `updateMany`, `deleteMany`) — these don't return individual IDs
- Reads `tenantId`, `userId`, `ipAddress`, `userAgent` from CLS context
- Extracts entity ID: from `result` for `create`, from `params.args.where` for `update`/`delete`
- Fire-and-forget: audit write happens after `next()` returns, failures are swallowed
- A failed audit log never blocks or rolls back a business operation

### 4.2 Action Mapping

| Prisma Action | AuditAction |
|---------------|-------------|
| `create`      | `CREATE`    |
| `update`      | `UPDATE`    |
| `delete`      | `DELETE`    |

---

## 5. API Endpoints

### 5.1 Audit Log (TENANT_ADMIN+)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/compliance/audit-logs` | Query audit logs with pagination, filters (entityType, action, performedBy, dateRange) |
| GET | `/compliance/audit-logs/:entityType/:entityId` | Full audit trail for a specific entity |

### 5.2 Consent (Any Authenticated User)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/compliance/consent` | Record consent acceptance (type + version) |
| DELETE | `/compliance/consent/:type` | Revoke consent (sets `revokedAt`) |
| GET | `/compliance/consent/me` | List current user's consent records |

### 5.3 Data Requests — User-facing (CUSTOMER, DRIVER)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/compliance/data-requests/export` | Request data export |
| POST | `/compliance/data-requests/deletion` | Request account deletion |
| GET | `/compliance/data-requests/me` | List my data requests |

### 5.4 Data Requests — Admin (TENANT_ADMIN+)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/compliance/data-requests` | List all data requests (paginated, filterable) |
| PATCH | `/compliance/data-requests/:id/process` | Process a pending request (triggers export or anonymization) |

---

## 6. GDPR: Data Export

`ComplianceService.exportUserData(userId)` collects data from all user-related tables:

```typescript
{
  user: { id, fullName, email, phone, locale, countryCode, createdAt },
  addresses: [...],
  orders: [{ ...order, items: [...] }],
  reviews: [...],
  payments: [{ id, gateway, method, status, amount, currency, createdAt }],
  walletTransactions: [...],
  favorites: [...],
  notifications: [...],
  consentRecords: [...],
  driverProfile: { ...profile, vehicles: [...], shifts: [...] } // if applicable
}
```

**Excluded fields:** `passwordHash`, `gatewayResponse` (may contain gateway secrets), internal IDs for related entities.

**Delivery:** JSON returned directly in the API response. No file storage for v1. `DataRequest` record tracks that the export was requested and completed.

---

## 7. GDPR: Anonymization (Right to Erasure)

`ComplianceService.anonymizeUser(userId)` runs in a single `$transaction`:

### 7.1 Anonymize (keep records for business reporting)

| Table | Fields | Replacement |
|-------|--------|-------------|
| User | fullName | `"[DELETED]"` |
| User | email | `"deleted_{cuid}@anon.local"` |
| User | phone | `null` |
| User | passwordHash | `null` |
| User | status | `DELETED` |
| User | deletedAt | `now()` |
| Order | specialNotes | `null` |
| Review | comment | `"[DELETED]"` |
| DriverProfile | (if exists) | zero out location, set status BANNED |

### 7.2 Hard-delete (no business reporting need)

| Table | Reason |
|-------|--------|
| CustomerAddress | PII (locations) |
| CustomerFavorite | Preference data |
| Cart + CartItem | Temporary data |
| DeviceToken | Device PII |
| RefreshToken | Session data |
| OtpChallenge | Auth data |
| Notification | User-specific content |
| DriverVehicle | PII (plate numbers) |
| DriverDocument | PII (ID documents) |

### 7.3 Keep intact

| Table | Reason |
|-------|--------|
| Order + OrderItem | Financial records, legal retention |
| PaymentTransaction | Financial audit trail |
| WalletAccount + WalletTransaction | Financial records |
| CouponUsage | Business analytics |
| AuditLog | Compliance trail (user ID retained for auditability) |

### 7.4 Additional actions

- Revoke all active consent records (set `revokedAt`)
- Create audit log entry: action=DELETE, entityType="User", metadata includes "GDPR anonymization"

---

## 8. Data Request Flow

### 8.1 Export Flow

1. User calls `POST /data-requests/export`
2. `DataRequest` created with status `PENDING`
3. System immediately processes: collects data, returns JSON
4. Status updated to `COMPLETED`, `completedAt` set

### 8.2 Deletion Flow

1. User calls `POST /data-requests/deletion`
2. `DataRequest` created with status `PENDING`
3. Admin reviews via `GET /data-requests` (filterable by status=PENDING)
4. Admin calls `PATCH /data-requests/:id/process`
5. Status → `PROCESSING`, anonymization runs
6. On success: status → `COMPLETED`
7. On failure: status → `FAILED`, `errorMessage` set

Admin approval for deletion prevents accidental/malicious self-deletion and gives the business the GDPR 30-day compliance window.

---

## 9. Testing Strategy

Following the existing Vitest + supertest e2e pattern:

### 9.1 Audit Tests (~8 tests)

- Audit log created on entity create/update/delete
- Audit log skipped for AuditLog model (no recursion)
- Audit log skipped for bulk operations
- Query audit logs with pagination
- Query audit trail for specific entity
- Audit log captures tenantId and performedBy from CLS

### 9.2 Consent Tests (~6 tests)

- Accept consent (new record created)
- Accept consent (updates existing with new version)
- Revoke consent (sets revokedAt)
- List user consent records
- Cannot accept same type+version twice
- Revoked consent shows in listing with revokedAt

### 9.3 GDPR Tests (~8 tests)

- Export returns all user data tables
- Export excludes sensitive fields (passwordHash, gatewayResponse)
- Anonymization replaces user PII
- Anonymization deletes addresses, favorites, carts, tokens
- Anonymization preserves orders, payments, wallet records
- Anonymization revokes all consent records
- Deletion request requires admin processing
- Data request status transitions

**Estimated total: ~22 tests across 3 test files.**

---

## 10. Integration Points

| Existing Component | Change |
|--------------------|--------|
| `TenantContextService` | Add userId, ipAddress, userAgent getters/setters |
| `PrismaService` | Register audit middleware in `onModuleInit()` |
| `CommonModule` | Register `AuditContextInterceptor` as global interceptor |
| `AppModule` | Import `ComplianceModule` |
| `User` (Prisma) | Add `consentRecords` and `dataRequests` relations |
No changes to existing service logic. The audit middleware is transparent to all existing modules.

---

## 11. Decisions & Constraints

1. **Record-level audit only** — no field-level diffs (old→new values)
2. **Write operations only** — reads are not audited
3. **Bulk operations skipped** — `createMany`/`updateMany`/`deleteMany` are not individually logged
4. **Synchronous export** — data returned in response, no background jobs or file storage
5. **Admin-gated deletion** — users cannot self-delete immediately; admin must process
6. **Fire-and-forget audit** — audit failures are swallowed, never block business operations
7. **Anonymize over hard-delete** — financial records preserved, PII replaced

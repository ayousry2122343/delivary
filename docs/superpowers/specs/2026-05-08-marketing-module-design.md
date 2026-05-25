# Marketing Module Design

Phase 7, sub-project 4 of 4 (final). Three modules: **CampaignsModule** (push/email campaigns), **BannersModule** (promotional banners), **EmailTemplatesModule** (email template CRUD + sending via adapter).

## Data Model

### New Enums

```prisma
enum CampaignStatus {
  DRAFT
  SCHEDULED
  SENDING
  SENT
  CANCELLED
}

enum CampaignChannel {
  PUSH
  EMAIL
}

enum CampaignAudience {
  ALL_USERS
  ALL_CUSTOMERS
  ALL_DRIVERS
  ALL_VENDOR_OWNERS
}

enum BannerStatus {
  ACTIVE
  INACTIVE
}
```

### Campaign

```prisma
model Campaign {
  id              String            @id @default(cuid())
  tenantId        String
  name            String
  channel         CampaignChannel
  audience        CampaignAudience
  status          CampaignStatus    @default(DRAFT)
  titleEn         String
  titleAr         String
  bodyEn          String
  bodyAr          String
  emailTemplateId String?
  scheduledAt     DateTime?
  sentAt          DateTime?
  cancelledAt     DateTime?
  recipientCount  Int               @default(0)
  createdById     String
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  createdBy       User              @relation(fields: [createdById], references: [id], onDelete: Restrict)
  emailTemplate   EmailTemplate?    @relation(fields: [emailTemplateId], references: [id], onDelete: SetNull)

  @@index([tenantId, status])
  @@index([tenantId, scheduledAt])
  @@map("campaigns")
}
```

### Banner

```prisma
model Banner {
  id        String       @id @default(cuid())
  tenantId  String
  titleEn   String
  titleAr   String
  imageUrl  String
  linkUrl   String?
  status    BannerStatus @default(ACTIVE)
  position  Int          @default(0)
  startsAt  DateTime     @default(now())
  endsAt    DateTime?
  createdAt DateTime     @default(now())
  updatedAt DateTime     @updatedAt

  @@index([tenantId, status])
  @@index([tenantId, position])
  @@map("banners")
}
```

### EmailTemplate

```prisma
model EmailTemplate {
  id          String     @id @default(cuid())
  tenantId    String
  name        String
  subjectEn   String
  subjectAr   String
  bodyHtmlEn  String
  bodyHtmlAr  String
  variables   Json       @default("[]")
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt

  campaigns   Campaign[]

  @@unique([tenantId, name])
  @@index([tenantId])
  @@map("email_templates")
}
```

### Relation additions to existing models

- `User`: add `campaigns Campaign[]`

## CampaignsModule

Location: `src/modules/campaigns/`

Files: `campaigns.module.ts`, `campaigns.controller.ts`, `campaigns.service.ts`, `campaigns.cron.ts`, `dto/campaign.dto.ts`

### Endpoints

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| POST | `/marketing/campaigns` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Create campaign (DRAFT) |
| GET | `/marketing/campaigns` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | List campaigns |
| GET | `/marketing/campaigns/:id` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Get campaign detail |
| PATCH | `/marketing/campaigns/:id` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Update draft campaign |
| POST | `/marketing/campaigns/:id/schedule` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Schedule campaign |
| POST | `/marketing/campaigns/:id/send` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Send campaign immediately |
| POST | `/marketing/campaigns/:id/cancel` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Cancel scheduled campaign |

### Campaign Status Transitions

```
DRAFT      -> SCHEDULED  (schedule with scheduledAt)
DRAFT      -> SENDING    (immediate send)
SCHEDULED  -> SENDING    (cron triggers or manual send)
SCHEDULED  -> CANCELLED  (cancel)
SENDING    -> SENT       (execution complete)
```

### Create Campaign

1. Validate `emailTemplateId` exists in tenant if channel=EMAIL
2. Create campaign with status=DRAFT
3. `logAudit('Campaign', AuditAction.CREATE, campaign.id)`

### Update Campaign

Only DRAFT campaigns can be updated. Returns 400 if status is not DRAFT.

### Schedule Campaign

1. Validate campaign is DRAFT
2. Set `scheduledAt` from DTO, transition to SCHEDULED
3. `logAudit('Campaign', AuditAction.UPDATE, campaign.id)`

### Send Campaign (immediate)

1. Validate campaign is DRAFT or SCHEDULED
2. Transition to SENDING
3. Execute campaign (see execution logic below)
4. Set `sentAt`, `recipientCount`, transition to SENT
5. `logAudit('Campaign', AuditAction.UPDATE, campaign.id)`

### Cancel Campaign

1. Validate campaign is SCHEDULED
2. Set `cancelledAt`, transition to CANCELLED
3. `logAudit('Campaign', AuditAction.UPDATE, campaign.id)`

### Campaign Execution Logic

1. Query users by audience:
   - `ALL_USERS`: all active users in tenant
   - `ALL_CUSTOMERS`: users with role=CUSTOMER in tenant
   - `ALL_DRIVERS`: users with role=DRIVER in tenant
   - `ALL_VENDOR_OWNERS`: users with role=VENDOR_OWNER in tenant
2. If channel=PUSH:
   - Create Notification records in bulk for each user (type=PROMOTION, title/body from campaign)
3. If channel=EMAIL:
   - Load email template, substitute variables (campaign title/body as variables)
   - Send email to each user via `EmailAdapter.sendEmail()`
4. Update `recipientCount` with actual count of users reached

### Scheduled Campaign Cron

`CampaignsCronService` with `@Cron('*/1 * * * *')` — every minute:
1. Find campaigns where `status=SCHEDULED` and `scheduledAt <= now()`
2. For each, execute the campaign (same logic as immediate send)
3. Uses `TenantContextService.runWithTenant()` to set tenant context for each campaign

### Query Filters

`status`, `channel`, `page`, `limit` (defaults: page=1, limit=20).

## BannersModule

Location: `src/modules/banners/`

Files: `banners.module.ts`, `banners.controller.ts`, `banners.service.ts`, `dto/banner.dto.ts`

### Endpoints

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| POST | `/marketing/banners` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Create banner |
| GET | `/marketing/banners` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | List all banners (admin) |
| GET | `/marketing/banners/active` | CUSTOMER, DRIVER, VENDOR_OWNER, TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Get active banners |
| PATCH | `/marketing/banners/:id` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Update banner |
| DELETE | `/marketing/banners/:id` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Delete banner |
| PATCH | `/marketing/banners/reorder` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Reorder banners |

### Create Banner

1. Auto-assign position as max(position) + 1 for the tenant
2. Create banner with status=ACTIVE by default
3. `logAudit('Banner', AuditAction.CREATE, banner.id)`

### Active Banners

Returns banners where:
- `status = ACTIVE`
- `startsAt <= now()`
- `endsAt IS NULL OR endsAt > now()`

Ordered by `position ASC`.

### Reorder Banners

Accepts array of `{ id: string, position: number }`. Updates each banner's position in a transaction.

### Update Banner

All fields optional: titleEn, titleAr, imageUrl, linkUrl, status, startsAt, endsAt.

### Delete Banner

Hard delete. `logAudit('Banner', AuditAction.DELETE, banner.id)`.

## EmailTemplatesModule

Location: `src/modules/email-templates/`

Files: `email-templates.module.ts`, `email-templates.controller.ts`, `email-templates.service.ts`, `email.adapter.ts`, `mock-email.adapter.ts`, `email.token.ts`, `dto/email-template.dto.ts`

### Endpoints

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| POST | `/marketing/email-templates` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Create template |
| GET | `/marketing/email-templates` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | List templates |
| GET | `/marketing/email-templates/:id` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Get template detail |
| PATCH | `/marketing/email-templates/:id` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Update template |
| DELETE | `/marketing/email-templates/:id` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Delete template |
| POST | `/marketing/email-templates/:id/preview` | TENANT_ADMIN, PLATFORM_SUPER_ADMIN | Preview with sample variables |

### Email Adapter Pattern

```typescript
// email.adapter.ts
export interface EmailAdapter {
  sendEmail(to: string, subject: string, htmlBody: string): Promise<void>;
}

// email.token.ts
export const EMAIL_ADAPTER = Symbol('EMAIL_ADAPTER');

// mock-email.adapter.ts
@Injectable()
export class MockEmailAdapter implements EmailAdapter {
  readonly sentEmails: { to: string; subject: string; htmlBody: string }[] = [];

  async sendEmail(to: string, subject: string, htmlBody: string): Promise<void> {
    this.sentEmails.push({ to, subject, htmlBody });
    Logger.log(`[MOCK EMAIL] to=${to} subject=${subject}`, 'MockEmailAdapter');
  }
}
```

Module registers `MockEmailAdapter` as default provider for `EMAIL_ADAPTER`. Tests can override.

### Template Variables

Templates use `{{variableName}}` placeholders. The `variables` field stores expected variable names as a JSON array (e.g., `["customerName", "orderNumber"]`).

### Preview Endpoint

Accepts a JSON object of variable values, renders the template with substitutions, returns the rendered HTML.

### Send Bulk (used by CampaignsModule)

`EmailTemplatesService.sendBulk(templateId, recipients: {email, variables}[])`:
1. Load template
2. For each recipient, substitute variables into subject + body
3. Send via `EmailAdapter.sendEmail()`

This method is exported and called by `CampaignsService` during campaign execution.

## DTOs

### CreateCampaignDto
- `name`: string, required, 3-200 chars
- `channel`: CampaignChannel enum, required
- `audience`: CampaignAudience enum, required
- `titleEn`: string, required, 3-200 chars
- `titleAr`: string, required, 3-200 chars
- `bodyEn`: string, required, 10-2000 chars
- `bodyAr`: string, required, 10-2000 chars
- `emailTemplateId`: string, optional (required if channel=EMAIL)

### UpdateCampaignDto
- All fields from CreateCampaignDto, all optional

### ScheduleCampaignDto
- `scheduledAt`: ISO date string, required, must be in the future

### CampaignListQueryDto
- `status`: CampaignStatus, optional
- `channel`: CampaignChannel, optional
- `page`: number, default 1
- `limit`: number, default 20

### CreateBannerDto
- `titleEn`: string, required
- `titleAr`: string, required
- `imageUrl`: string, required (URL)
- `linkUrl`: string, optional (URL)
- `startsAt`: ISO date string, optional (defaults to now)
- `endsAt`: ISO date string, optional

### UpdateBannerDto
- All fields optional + `status`: BannerStatus

### ReorderBannersDto
- `items`: array of `{ id: string, position: number }`, required

### CreateEmailTemplateDto
- `name`: string, required, 3-100 chars
- `subjectEn`: string, required
- `subjectAr`: string, required
- `bodyHtmlEn`: string, required
- `bodyHtmlAr`: string, required
- `variables`: string[], optional (default [])

### UpdateEmailTemplateDto
- All fields optional

### PreviewEmailTemplateDto
- `variables`: Record<string, string>, required

## Testing Strategy

### E2e Tests (3 test files)

**`test/campaigns.e2e-spec.ts`:**
- Create PUSH campaign (DRAFT)
- Create EMAIL campaign with template
- List campaigns with filters
- Update draft campaign
- Schedule campaign
- Cancel scheduled campaign
- Send campaign immediately (verify Notification records created)
- Cannot update non-DRAFT campaign

**`test/banners.e2e-spec.ts`:**
- Create banner
- List all banners (admin)
- Get active banners (respects date range and status)
- Update banner
- Reorder banners
- Delete banner

**`test/email-templates.e2e-spec.ts`:**
- Create email template
- List templates
- Update template
- Preview template with variables
- Delete template
- Duplicate name within tenant returns 409

## Wiring

- Add `CampaignsModule`, `BannersModule`, `EmailTemplatesModule` to `AppModule.imports`
- CampaignsModule imports `NotificationsModule` (for createBulk) and `EmailTemplatesModule` (for sendBulk)
- Add new models and enums to `prisma/schema.prisma`
- Add `campaigns Campaign[]` relation to User model
- Run `prisma migrate dev` (or `db push` if drift exists)

## Audit Logging

All CRUD operations logged via `PrismaService.logAudit()`:
- Campaign: CREATE, UPDATE (schedule/send/cancel)
- Banner: CREATE, UPDATE, DELETE
- EmailTemplate: CREATE, UPDATE, DELETE

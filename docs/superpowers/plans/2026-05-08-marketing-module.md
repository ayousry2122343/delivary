# Marketing Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add marketing capabilities — push/email campaigns with audience targeting, promotional banner management, and email templates with adapter-based sending.

**Architecture:** Three NestJS modules — `EmailTemplatesModule` (template CRUD + email adapter), `BannersModule` (banner CRUD + active banners endpoint), `CampaignsModule` (campaign CRUD + scheduling cron + execution via NotificationsService and EmailTemplatesService). EmailTemplatesModule is built first because CampaignsModule depends on it.

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL 16, TypeScript 5.9, Vitest + supertest

---

## File Structure

### New files

| File | Responsibility |
|------|---------------|
| `apps/api/src/modules/email-templates/email.token.ts` | `EMAIL_ADAPTER` injection token |
| `apps/api/src/modules/email-templates/email.adapter.ts` | `EmailAdapter` interface |
| `apps/api/src/modules/email-templates/mock-email.adapter.ts` | Mock implementation for dev/test |
| `apps/api/src/modules/email-templates/email-templates.service.ts` | Template CRUD + sendBulk |
| `apps/api/src/modules/email-templates/email-templates.controller.ts` | 6 endpoints |
| `apps/api/src/modules/email-templates/email-templates.module.ts` | Module definition, exports service |
| `apps/api/src/modules/email-templates/dto/email-template.dto.ts` | DTOs |
| `apps/api/src/modules/banners/banners.service.ts` | Banner CRUD + active query |
| `apps/api/src/modules/banners/banners.controller.ts` | 6 endpoints |
| `apps/api/src/modules/banners/banners.module.ts` | Module definition |
| `apps/api/src/modules/banners/dto/banner.dto.ts` | DTOs |
| `apps/api/src/modules/campaigns/campaigns.service.ts` | Campaign CRUD + execution |
| `apps/api/src/modules/campaigns/campaigns.cron.ts` | Scheduled campaign cron job |
| `apps/api/src/modules/campaigns/campaigns.controller.ts` | 7 endpoints |
| `apps/api/src/modules/campaigns/campaigns.module.ts` | Module definition |
| `apps/api/src/modules/campaigns/dto/campaign.dto.ts` | DTOs |
| `apps/api/test/email-templates.e2e-spec.ts` | E2e tests |
| `apps/api/test/banners.e2e-spec.ts` | E2e tests |
| `apps/api/test/campaigns.e2e-spec.ts` | E2e tests |

### Modified files

| File | Change |
|------|--------|
| `apps/api/prisma/schema.prisma` | Add 4 enums, 3 models, User relation |
| `apps/api/src/app.module.ts` | Import 3 new modules |

---

## Task 1: Prisma Schema — Enums, Models, Relations

**Files:**
- Modify: `apps/api/prisma/schema.prisma`

- [ ] **Step 1: Add enums and models to schema**

Open `apps/api/prisma/schema.prisma`. At the END of the file (after the `TicketMessage` model), add:

```prisma
// ───────────────────────────── Marketing ─────────────────────────────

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

- [ ] **Step 2: Add relation field to User model**

Find the `model User` block. Add after the existing ticket relations:

```prisma
  campaigns        Campaign[]
```

- [ ] **Step 3: Apply schema changes**

Run:
```bash
cd apps/api && npx prisma db push
```

- [ ] **Step 4: Verify Prisma client**

Run:
```bash
cd apps/api && npx prisma generate
```

- [ ] **Step 5: Commit**

```bash
git add apps/api/prisma/
git commit -m "feat(marketing): add EmailTemplate, Banner, Campaign schema models

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 2: Email Adapter + Token + EmailTemplate DTOs

**Files:**
- Create: `apps/api/src/modules/email-templates/email.token.ts`
- Create: `apps/api/src/modules/email-templates/email.adapter.ts`
- Create: `apps/api/src/modules/email-templates/mock-email.adapter.ts`
- Create: `apps/api/src/modules/email-templates/dto/email-template.dto.ts`

- [ ] **Step 1: Create the injection token**

Create `apps/api/src/modules/email-templates/email.token.ts`:

```typescript
export const EMAIL_ADAPTER = Symbol('EMAIL_ADAPTER');
```

- [ ] **Step 2: Create the adapter interface**

Create `apps/api/src/modules/email-templates/email.adapter.ts`:

```typescript
export interface EmailAdapter {
  sendEmail(to: string, subject: string, htmlBody: string): Promise<void>;
}
```

- [ ] **Step 3: Create the mock adapter**

Create `apps/api/src/modules/email-templates/mock-email.adapter.ts`:

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { EmailAdapter } from './email.adapter';

@Injectable()
export class MockEmailAdapter implements EmailAdapter {
  private readonly logger = new Logger(MockEmailAdapter.name);
  public readonly sentEmails: { to: string; subject: string; htmlBody: string }[] = [];

  async sendEmail(to: string, subject: string, htmlBody: string): Promise<void> {
    this.sentEmails.push({ to, subject, htmlBody });
    this.logger.log(`[MOCK EMAIL] to=${to} subject=${subject}`);
  }
}
```

- [ ] **Step 4: Create the DTOs**

Create `apps/api/src/modules/email-templates/dto/email-template.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateEmailTemplateDto {
  @ApiProperty({ minLength: 3, maxLength: 100 })
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name!: string;

  @ApiProperty()
  @IsString()
  subjectEn!: string;

  @ApiProperty()
  @IsString()
  subjectAr!: string;

  @ApiProperty()
  @IsString()
  bodyHtmlEn!: string;

  @ApiProperty()
  @IsString()
  bodyHtmlAr!: string;

  @ApiPropertyOptional({ type: [String], default: [] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variables?: string[];
}

export class UpdateEmailTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subjectEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subjectAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bodyHtmlEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bodyHtmlAr?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variables?: string[];
}

export class PreviewEmailTemplateDto {
  @ApiProperty()
  @IsObject()
  variables!: Record<string, string>;
}

export class EmailTemplateListQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}
```

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/email-templates/
git commit -m "feat(marketing): add email adapter pattern and template DTOs

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 3: EmailTemplatesService

**Files:**
- Create: `apps/api/src/modules/email-templates/email-templates.service.ts`

- [ ] **Step 1: Create the service**

Create `apps/api/src/modules/email-templates/email-templates.service.ts`:

```typescript
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  Inject,
} from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { EmailAdapter } from './email.adapter';
import { EMAIL_ADAPTER } from './email.token';
import {
  CreateEmailTemplateDto,
  UpdateEmailTemplateDto,
  PreviewEmailTemplateDto,
  EmailTemplateListQueryDto,
} from './dto/email-template.dto';

@Injectable()
export class EmailTemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
    @Inject(EMAIL_ADAPTER) private readonly emailAdapter: EmailAdapter,
  ) {}

  async create(dto: CreateEmailTemplateDto) {
    const tenantId = this.requireTenant();

    const existing = await this.prisma.emailTemplate.findUnique({
      where: { tenantId_name: { tenantId, name: dto.name } },
    });
    if (existing) {
      throw new ConflictException('Template with this name already exists');
    }

    const template = await this.prisma.emailTemplate.create({
      data: {
        tenantId,
        name: dto.name,
        subjectEn: dto.subjectEn,
        subjectAr: dto.subjectAr,
        bodyHtmlEn: dto.bodyHtmlEn,
        bodyHtmlAr: dto.bodyHtmlAr,
        variables: (dto.variables ?? []) as Prisma.InputJsonValue,
      },
    });

    this.prisma.logAudit('EmailTemplate', AuditAction.CREATE, template.id);
    return template;
  }

  async list(query: EmailTemplateListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.EmailTemplateWhereInput = { tenantId };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.emailTemplate.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.emailTemplate.count({ where }),
    ]);

    return { data, total };
  }

  async findOne(id: string) {
    const tenantId = this.requireTenant();

    const template = await this.prisma.emailTemplate.findFirst({
      where: { id, tenantId },
    });
    if (!template) throw new NotFoundException('Email template not found');
    return template;
  }

  async update(id: string, dto: UpdateEmailTemplateDto) {
    const tenantId = this.requireTenant();
    await this.findOne(id);

    if (dto.name) {
      const existing = await this.prisma.emailTemplate.findFirst({
        where: { tenantId, name: dto.name, NOT: { id } },
      });
      if (existing) {
        throw new ConflictException('Template with this name already exists');
      }
    }

    const updated = await this.prisma.emailTemplate.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.subjectEn !== undefined && { subjectEn: dto.subjectEn }),
        ...(dto.subjectAr !== undefined && { subjectAr: dto.subjectAr }),
        ...(dto.bodyHtmlEn !== undefined && { bodyHtmlEn: dto.bodyHtmlEn }),
        ...(dto.bodyHtmlAr !== undefined && { bodyHtmlAr: dto.bodyHtmlAr }),
        ...(dto.variables !== undefined && { variables: dto.variables as Prisma.InputJsonValue }),
      },
    });

    this.prisma.logAudit('EmailTemplate', AuditAction.UPDATE, id);
    return updated;
  }

  async remove(id: string) {
    await this.findOne(id);

    await this.prisma.emailTemplate.delete({ where: { id } });
    this.prisma.logAudit('EmailTemplate', AuditAction.DELETE, id);
    return { success: true };
  }

  async preview(id: string, dto: PreviewEmailTemplateDto) {
    const template = await this.findOne(id);
    return {
      subjectEn: this.substituteVariables(template.subjectEn, dto.variables),
      subjectAr: this.substituteVariables(template.subjectAr, dto.variables),
      bodyHtmlEn: this.substituteVariables(template.bodyHtmlEn, dto.variables),
      bodyHtmlAr: this.substituteVariables(template.bodyHtmlAr, dto.variables),
    };
  }

  async sendBulk(
    templateId: string,
    recipients: { email: string; variables: Record<string, string> }[],
  ) {
    const template = await this.findOne(templateId);

    for (const recipient of recipients) {
      const subject = this.substituteVariables(template.subjectEn, recipient.variables);
      const body = this.substituteVariables(template.bodyHtmlEn, recipient.variables);
      await this.emailAdapter.sendEmail(recipient.email, subject, body);
    }

    return { count: recipients.length };
  }

  private substituteVariables(text: string, variables: Record<string, string>): string {
    return text.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] ?? `{{${key}}}`);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/modules/email-templates/
git commit -m "feat(marketing): add EmailTemplatesService with CRUD, preview, and sendBulk

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 4: EmailTemplatesController + Module + Wire into AppModule

**Files:**
- Create: `apps/api/src/modules/email-templates/email-templates.controller.ts`
- Create: `apps/api/src/modules/email-templates/email-templates.module.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create the controller**

Create `apps/api/src/modules/email-templates/email-templates.controller.ts`:

```typescript
import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { EmailTemplatesService } from './email-templates.service';
import {
  CreateEmailTemplateDto,
  UpdateEmailTemplateDto,
  PreviewEmailTemplateDto,
  EmailTemplateListQueryDto,
} from './dto/email-template.dto';

@ApiTags('marketing')
@ApiBearerAuth()
@Controller('marketing/email-templates')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
export class EmailTemplatesController {
  constructor(private readonly templates: EmailTemplatesService) {}

  @Post()
  @ApiOperation({ summary: 'Create email template' })
  async create(@Body() dto: CreateEmailTemplateDto) {
    return { data: await this.templates.create(dto) };
  }

  @Get()
  @ApiOperation({ summary: 'List email templates' })
  async list(@Query() query: EmailTemplateListQueryDto) {
    const result = await this.templates.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get email template detail' })
  async findOne(@Param('id') id: string) {
    return { data: await this.templates.findOne(id) };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update email template' })
  async update(@Param('id') id: string, @Body() dto: UpdateEmailTemplateDto) {
    return { data: await this.templates.update(id, dto) };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete email template' })
  async remove(@Param('id') id: string) {
    return { data: await this.templates.remove(id) };
  }

  @Post(':id/preview')
  @ApiOperation({ summary: 'Preview template with sample variables' })
  async preview(@Param('id') id: string, @Body() dto: PreviewEmailTemplateDto) {
    return { data: await this.templates.preview(id, dto) };
  }
}
```

- [ ] **Step 2: Create the module**

Create `apps/api/src/modules/email-templates/email-templates.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { EmailTemplatesController } from './email-templates.controller';
import { EmailTemplatesService } from './email-templates.service';
import { MockEmailAdapter } from './mock-email.adapter';
import { EMAIL_ADAPTER } from './email.token';

@Module({
  controllers: [EmailTemplatesController],
  providers: [
    EmailTemplatesService,
    { provide: EMAIL_ADAPTER, useClass: MockEmailAdapter },
  ],
  exports: [EmailTemplatesService],
})
export class EmailTemplatesModule {}
```

- [ ] **Step 3: Add to AppModule**

In `apps/api/src/app.module.ts`:
- Add import: `import { EmailTemplatesModule } from './modules/email-templates/email-templates.module';`
- Add `EmailTemplatesModule` to the `imports` array, after `SupportChatModule`

- [ ] **Step 4: Verify compilation**

Run:
```bash
cd apps/api && npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/email-templates/ apps/api/src/app.module.ts
git commit -m "feat(marketing): wire EmailTemplatesModule into AppModule

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 5: Banner DTOs + Service

**Files:**
- Create: `apps/api/src/modules/banners/dto/banner.dto.ts`
- Create: `apps/api/src/modules/banners/banners.service.ts`

- [ ] **Step 1: Create the DTOs**

Create `apps/api/src/modules/banners/dto/banner.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  Max,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BannerStatus } from '@prisma/client';

export class CreateBannerDto {
  @ApiProperty()
  @IsString()
  titleEn!: string;

  @ApiProperty()
  @IsString()
  titleAr!: string;

  @ApiProperty()
  @IsString()
  imageUrl!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endsAt?: string;
}

export class UpdateBannerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  titleEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  titleAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkUrl?: string;

  @ApiPropertyOptional({ enum: BannerStatus })
  @IsOptional()
  @IsEnum(BannerStatus)
  status?: BannerStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endsAt?: string;
}

export class ReorderItemDto {
  @ApiProperty()
  @IsString()
  id!: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  position!: number;
}

export class ReorderBannersDto {
  @ApiProperty({ type: [ReorderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReorderItemDto)
  items!: ReorderItemDto[];
}

export class BannerListQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}
```

- [ ] **Step 2: Create the service**

Create `apps/api/src/modules/banners/banners.service.ts`:

```typescript
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, BannerStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import {
  CreateBannerDto,
  UpdateBannerDto,
  ReorderBannersDto,
  BannerListQueryDto,
} from './dto/banner.dto';

@Injectable()
export class BannersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(dto: CreateBannerDto) {
    const tenantId = this.requireTenant();

    const maxPos = await this.prisma.banner.aggregate({
      where: { tenantId },
      _max: { position: true },
    });

    const banner = await this.prisma.banner.create({
      data: {
        tenantId,
        titleEn: dto.titleEn,
        titleAr: dto.titleAr,
        imageUrl: dto.imageUrl,
        linkUrl: dto.linkUrl ?? null,
        position: (maxPos._max.position ?? -1) + 1,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : new Date(),
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      },
    });

    this.prisma.logAudit('Banner', AuditAction.CREATE, banner.id);
    return banner;
  }

  async list(query: BannerListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.BannerWhereInput = { tenantId };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.banner.findMany({
        where,
        orderBy: { position: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.banner.count({ where }),
    ]);

    return { data, total };
  }

  async findActive() {
    const tenantId = this.requireTenant();
    const now = new Date();

    const data = await this.prisma.banner.findMany({
      where: {
        tenantId,
        status: BannerStatus.ACTIVE,
        startsAt: { lte: now },
        OR: [
          { endsAt: null },
          { endsAt: { gt: now } },
        ],
      },
      orderBy: { position: 'asc' },
    });

    return data;
  }

  async update(id: string, dto: UpdateBannerDto) {
    const tenantId = this.requireTenant();

    const banner = await this.prisma.banner.findFirst({
      where: { id, tenantId },
    });
    if (!banner) throw new NotFoundException('Banner not found');

    const updated = await this.prisma.banner.update({
      where: { id },
      data: {
        ...(dto.titleEn !== undefined && { titleEn: dto.titleEn }),
        ...(dto.titleAr !== undefined && { titleAr: dto.titleAr }),
        ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
        ...(dto.linkUrl !== undefined && { linkUrl: dto.linkUrl }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.startsAt !== undefined && { startsAt: new Date(dto.startsAt) }),
        ...(dto.endsAt !== undefined && { endsAt: new Date(dto.endsAt) }),
      },
    });

    this.prisma.logAudit('Banner', AuditAction.UPDATE, id);
    return updated;
  }

  async remove(id: string) {
    const tenantId = this.requireTenant();

    const banner = await this.prisma.banner.findFirst({
      where: { id, tenantId },
    });
    if (!banner) throw new NotFoundException('Banner not found');

    await this.prisma.banner.delete({ where: { id } });
    this.prisma.logAudit('Banner', AuditAction.DELETE, id);
    return { success: true };
  }

  async reorder(dto: ReorderBannersDto) {
    const tenantId = this.requireTenant();

    await this.prisma.$transaction(
      dto.items.map((item) =>
        this.prisma.banner.updateMany({
          where: { id: item.id, tenantId },
          data: { position: item.position },
        }),
      ),
    );

    return { success: true };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/modules/banners/
git commit -m "feat(marketing): add BannersService with CRUD, active query, and reorder

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 6: BannersController + Module + Wire into AppModule

**Files:**
- Create: `apps/api/src/modules/banners/banners.controller.ts`
- Create: `apps/api/src/modules/banners/banners.module.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create the controller**

Create `apps/api/src/modules/banners/banners.controller.ts`:

```typescript
import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { BannersService } from './banners.service';
import {
  CreateBannerDto,
  UpdateBannerDto,
  ReorderBannersDto,
  BannerListQueryDto,
} from './dto/banner.dto';

@ApiTags('marketing')
@ApiBearerAuth()
@Controller('marketing/banners')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BannersController {
  constructor(private readonly banners: BannersService) {}

  @Post()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Create banner' })
  async create(@Body() dto: CreateBannerDto) {
    return { data: await this.banners.create(dto) };
  }

  @Get()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List all banners (admin)' })
  async list(@Query() query: BannerListQueryDto) {
    const result = await this.banners.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('active')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Get active banners for display' })
  async findActive() {
    return { data: await this.banners.findActive() };
  }

  @Patch('reorder')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Reorder banners' })
  async reorder(@Body() dto: ReorderBannersDto) {
    return { data: await this.banners.reorder(dto) };
  }

  @Patch(':id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Update banner' })
  async update(@Param('id') id: string, @Body() dto: UpdateBannerDto) {
    return { data: await this.banners.update(id, dto) };
  }

  @Delete(':id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Delete banner' })
  async remove(@Param('id') id: string) {
    return { data: await this.banners.remove(id) };
  }
}
```

- [ ] **Step 2: Create the module**

Create `apps/api/src/modules/banners/banners.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { BannersController } from './banners.controller';
import { BannersService } from './banners.service';

@Module({
  controllers: [BannersController],
  providers: [BannersService],
})
export class BannersModule {}
```

- [ ] **Step 3: Add to AppModule**

In `apps/api/src/app.module.ts`:
- Add import: `import { BannersModule } from './modules/banners/banners.module';`
- Add `BannersModule` to the `imports` array, after `EmailTemplatesModule`

- [ ] **Step 4: Verify compilation**

Run:
```bash
cd apps/api && npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/banners/ apps/api/src/app.module.ts
git commit -m "feat(marketing): wire BannersModule into AppModule

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 7: Campaign DTOs + Service

**Files:**
- Create: `apps/api/src/modules/campaigns/dto/campaign.dto.ts`
- Create: `apps/api/src/modules/campaigns/campaigns.service.ts`

- [ ] **Step 1: Create the DTOs**

Create `apps/api/src/modules/campaigns/dto/campaign.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CampaignAudience,
  CampaignChannel,
  CampaignStatus,
} from '@prisma/client';

export class CreateCampaignDto {
  @ApiProperty({ minLength: 3, maxLength: 200 })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  name!: string;

  @ApiProperty({ enum: CampaignChannel })
  @IsEnum(CampaignChannel)
  channel!: CampaignChannel;

  @ApiProperty({ enum: CampaignAudience })
  @IsEnum(CampaignAudience)
  audience!: CampaignAudience;

  @ApiProperty({ minLength: 3, maxLength: 200 })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleEn!: string;

  @ApiProperty({ minLength: 3, maxLength: 200 })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleAr!: string;

  @ApiProperty({ minLength: 10, maxLength: 2000 })
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  bodyEn!: string;

  @ApiProperty({ minLength: 10, maxLength: 2000 })
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  bodyAr!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  emailTemplateId?: string;
}

export class UpdateCampaignDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({ enum: CampaignChannel })
  @IsOptional()
  @IsEnum(CampaignChannel)
  channel?: CampaignChannel;

  @ApiPropertyOptional({ enum: CampaignAudience })
  @IsOptional()
  @IsEnum(CampaignAudience)
  audience?: CampaignAudience;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  bodyEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  bodyAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  emailTemplateId?: string;
}

export class ScheduleCampaignDto {
  @ApiProperty()
  @IsDateString()
  scheduledAt!: string;
}

export class CampaignListQueryDto {
  @ApiPropertyOptional({ enum: CampaignStatus })
  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;

  @ApiPropertyOptional({ enum: CampaignChannel })
  @IsOptional()
  @IsEnum(CampaignChannel)
  channel?: CampaignChannel;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}
```

- [ ] **Step 2: Create the service**

Create `apps/api/src/modules/campaigns/campaigns.service.ts`:

```typescript
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import {
  AuditAction,
  CampaignAudience,
  CampaignChannel,
  CampaignStatus,
  NotificationType,
  Prisma,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailTemplatesService } from '../email-templates/email-templates.service';
import {
  CreateCampaignDto,
  UpdateCampaignDto,
  ScheduleCampaignDto,
  CampaignListQueryDto,
} from './dto/campaign.dto';

interface AuthUser {
  id: string;
  tenantId: string | null;
  role: string;
}

const AUDIENCE_ROLE_MAP: Record<string, UserRole | null> = {
  ALL_USERS: null,
  ALL_CUSTOMERS: UserRole.CUSTOMER,
  ALL_DRIVERS: UserRole.DRIVER,
  ALL_VENDOR_OWNERS: UserRole.VENDOR_OWNER,
};

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
    private readonly notifications: NotificationsService,
    private readonly emailTemplates: EmailTemplatesService,
  ) {}

  async create(userId: string, dto: CreateCampaignDto) {
    const tenantId = this.requireTenant();

    if (dto.channel === CampaignChannel.EMAIL && !dto.emailTemplateId) {
      throw new BadRequestException('emailTemplateId is required for EMAIL campaigns');
    }

    if (dto.emailTemplateId) {
      const template = await this.prisma.emailTemplate.findFirst({
        where: { id: dto.emailTemplateId, tenantId },
      });
      if (!template) throw new NotFoundException('Email template not found');
    }

    const campaign = await this.prisma.campaign.create({
      data: {
        tenantId,
        name: dto.name,
        channel: dto.channel,
        audience: dto.audience,
        titleEn: dto.titleEn,
        titleAr: dto.titleAr,
        bodyEn: dto.bodyEn,
        bodyAr: dto.bodyAr,
        emailTemplateId: dto.emailTemplateId ?? null,
        createdById: userId,
      },
    });

    this.prisma.logAudit('Campaign', AuditAction.CREATE, campaign.id);
    return campaign;
  }

  async list(query: CampaignListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.CampaignWhereInput = { tenantId };
    if (query.status) where.status = query.status;
    if (query.channel) where.channel = query.channel;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.campaign.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          createdBy: { select: { id: true, fullName: true } },
        },
      }),
      this.prisma.campaign.count({ where }),
    ]);

    return { data, total };
  }

  async findOne(id: string) {
    const tenantId = this.requireTenant();

    const campaign = await this.prisma.campaign.findFirst({
      where: { id, tenantId },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        emailTemplate: { select: { id: true, name: true } },
      },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    return campaign;
  }

  async update(id: string, dto: UpdateCampaignDto) {
    const campaign = await this.findOne(id);

    if (campaign.status !== CampaignStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT campaigns can be updated');
    }

    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.channel !== undefined && { channel: dto.channel }),
        ...(dto.audience !== undefined && { audience: dto.audience }),
        ...(dto.titleEn !== undefined && { titleEn: dto.titleEn }),
        ...(dto.titleAr !== undefined && { titleAr: dto.titleAr }),
        ...(dto.bodyEn !== undefined && { bodyEn: dto.bodyEn }),
        ...(dto.bodyAr !== undefined && { bodyAr: dto.bodyAr }),
        ...(dto.emailTemplateId !== undefined && { emailTemplateId: dto.emailTemplateId }),
      },
    });

    this.prisma.logAudit('Campaign', AuditAction.UPDATE, id);
    return updated;
  }

  async schedule(id: string, dto: ScheduleCampaignDto) {
    const campaign = await this.findOne(id);

    if (campaign.status !== CampaignStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT campaigns can be scheduled');
    }

    const scheduledAt = new Date(dto.scheduledAt);
    if (scheduledAt <= new Date()) {
      throw new BadRequestException('scheduledAt must be in the future');
    }

    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        status: CampaignStatus.SCHEDULED,
        scheduledAt,
      },
    });

    this.prisma.logAudit('Campaign', AuditAction.UPDATE, id);
    return updated;
  }

  async send(id: string) {
    const campaign = await this.findOne(id);

    if (
      campaign.status !== CampaignStatus.DRAFT &&
      campaign.status !== CampaignStatus.SCHEDULED
    ) {
      throw new BadRequestException('Only DRAFT or SCHEDULED campaigns can be sent');
    }

    await this.prisma.campaign.update({
      where: { id },
      data: { status: CampaignStatus.SENDING },
    });

    const count = await this.executeCampaign(campaign);

    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        status: CampaignStatus.SENT,
        sentAt: new Date(),
        recipientCount: count,
      },
    });

    this.prisma.logAudit('Campaign', AuditAction.UPDATE, id);
    return updated;
  }

  async cancel(id: string) {
    const campaign = await this.findOne(id);

    if (campaign.status !== CampaignStatus.SCHEDULED) {
      throw new BadRequestException('Only SCHEDULED campaigns can be cancelled');
    }

    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        status: CampaignStatus.CANCELLED,
        cancelledAt: new Date(),
      },
    });

    this.prisma.logAudit('Campaign', AuditAction.UPDATE, id);
    return updated;
  }

  async executeScheduledCampaigns() {
    const now = new Date();

    const campaigns = await this.prisma.campaign.findMany({
      where: {
        status: CampaignStatus.SCHEDULED,
        scheduledAt: { lte: now },
      },
    });

    for (const campaign of campaigns) {
      await this.tenantCtx.runWithTenant(campaign.tenantId, async () => {
        await this.send(campaign.id);
      });
    }

    return { processed: campaigns.length };
  }

  private async executeCampaign(campaign: {
    id: string;
    tenantId: string;
    channel: CampaignChannel;
    audience: CampaignAudience;
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
    emailTemplateId: string | null;
  }): Promise<number> {
    const role = AUDIENCE_ROLE_MAP[campaign.audience];
    const userWhere: Prisma.UserWhereInput = {
      tenantId: campaign.tenantId,
      status: 'ACTIVE',
    };
    if (role) userWhere.role = role;

    const users = await this.prisma.user.findMany({
      where: userWhere,
      select: { id: true, email: true },
    });

    if (users.length === 0) return 0;

    if (campaign.channel === CampaignChannel.PUSH) {
      await this.notifications.createBulk({
        userIds: users.map((u) => u.id),
        type: NotificationType.PROMOTION,
        titleEn: campaign.titleEn,
        titleAr: campaign.titleAr,
        bodyEn: campaign.bodyEn,
        bodyAr: campaign.bodyAr,
      });
    } else if (campaign.channel === CampaignChannel.EMAIL && campaign.emailTemplateId) {
      const recipients = users
        .filter((u) => u.email)
        .map((u) => ({
          email: u.email!,
          variables: { title: campaign.titleEn, body: campaign.bodyEn },
        }));

      if (recipients.length > 0) {
        await this.emailTemplates.sendBulk(campaign.emailTemplateId, recipients);
      }
    }

    return users.length;
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/modules/campaigns/
git commit -m "feat(marketing): add CampaignsService with CRUD, scheduling, and execution

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 8: CampaignsCron + Controller + Module + Wire into AppModule

**Files:**
- Create: `apps/api/src/modules/campaigns/campaigns.cron.ts`
- Create: `apps/api/src/modules/campaigns/campaigns.controller.ts`
- Create: `apps/api/src/modules/campaigns/campaigns.module.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create the cron service**

Create `apps/api/src/modules/campaigns/campaigns.cron.ts`:

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CampaignsService } from './campaigns.service';

@Injectable()
export class CampaignsCronService {
  private readonly logger = new Logger(CampaignsCronService.name);

  constructor(private readonly campaigns: CampaignsService) {}

  @Cron('*/1 * * * *')
  async processScheduledCampaigns() {
    const result = await this.campaigns.executeScheduledCampaigns();
    if (result.processed > 0) {
      this.logger.log(`Processed ${result.processed} scheduled campaign(s)`);
    }
  }
}
```

- [ ] **Step 2: Create the controller**

Create `apps/api/src/modules/campaigns/campaigns.controller.ts`:

```typescript
import {
  Controller,
  Post,
  Get,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CampaignsService } from './campaigns.service';
import {
  CreateCampaignDto,
  UpdateCampaignDto,
  ScheduleCampaignDto,
  CampaignListQueryDto,
} from './dto/campaign.dto';

interface AuthUser {
  id: string;
  tenantId: string | null;
  role: string;
}

@ApiTags('marketing')
@ApiBearerAuth()
@Controller('marketing/campaigns')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
export class CampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Post()
  @ApiOperation({ summary: 'Create campaign (DRAFT)' })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCampaignDto,
  ) {
    return { data: await this.campaigns.create(user.id, dto) };
  }

  @Get()
  @ApiOperation({ summary: 'List campaigns' })
  async list(@Query() query: CampaignListQueryDto) {
    const result = await this.campaigns.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get campaign detail' })
  async findOne(@Param('id') id: string) {
    return { data: await this.campaigns.findOne(id) };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update draft campaign' })
  async update(@Param('id') id: string, @Body() dto: UpdateCampaignDto) {
    return { data: await this.campaigns.update(id, dto) };
  }

  @Post(':id/schedule')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Schedule campaign' })
  async schedule(@Param('id') id: string, @Body() dto: ScheduleCampaignDto) {
    return { data: await this.campaigns.schedule(id, dto) };
  }

  @Post(':id/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send campaign immediately' })
  async send(@Param('id') id: string) {
    return { data: await this.campaigns.send(id) };
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel scheduled campaign' })
  async cancel(@Param('id') id: string) {
    return { data: await this.campaigns.cancel(id) };
  }
}
```

- [ ] **Step 3: Create the module**

Create `apps/api/src/modules/campaigns/campaigns.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { EmailTemplatesModule } from '../email-templates/email-templates.module';
import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';
import { CampaignsCronService } from './campaigns.cron';

@Module({
  imports: [EmailTemplatesModule],
  controllers: [CampaignsController],
  providers: [CampaignsService, CampaignsCronService],
})
export class CampaignsModule {}
```

- [ ] **Step 4: Add to AppModule**

In `apps/api/src/app.module.ts`:
- Add import: `import { CampaignsModule } from './modules/campaigns/campaigns.module';`
- Add `CampaignsModule` to the `imports` array, after `BannersModule`

- [ ] **Step 5: Verify compilation**

Run:
```bash
cd apps/api && npx tsc --noEmit
```

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/modules/campaigns/ apps/api/src/app.module.ts
git commit -m "feat(marketing): wire CampaignsModule with cron into AppModule

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 9: E2e Tests — Email Templates

**Files:**
- Create: `apps/api/test/email-templates.e2e-spec.ts`

- [ ] **Step 1: Create the test file**

Create `apps/api/test/email-templates.e2e-spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Email Templates (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(new MockSmsAdapter())
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    slug = `emailtpl-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Email Template Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (tenant) {
      await prisma.campaign.deleteMany({ where: { tenantId } });
      await prisma.emailTemplate.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await app.close();
  });

  let templateId: string;

  it('POST /marketing/email-templates — create template → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/marketing/email-templates')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'welcome-email',
        subjectEn: 'Welcome {{name}}!',
        subjectAr: 'مرحبا {{name}}!',
        bodyHtmlEn: '<h1>Welcome {{name}}</h1><p>Your code: {{code}}</p>',
        bodyHtmlAr: '<h1>مرحبا {{name}}</h1><p>الكود: {{code}}</p>',
        variables: ['name', 'code'],
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      name: 'welcome-email',
    });
    templateId = res.body.data.id;
  });

  it('POST /marketing/email-templates — duplicate name → 409', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/marketing/email-templates')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'welcome-email',
        subjectEn: 'Dup',
        subjectAr: 'Dup',
        bodyHtmlEn: '<p>dup</p>',
        bodyHtmlAr: '<p>dup</p>',
      })
      .expect(409);
  });

  it('GET /marketing/email-templates — list → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/email-templates')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.meta.total).toBe(1);
  });

  it('GET /marketing/email-templates/:id — get detail → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/marketing/email-templates/${templateId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.name).toBe('welcome-email');
  });

  it('PATCH /marketing/email-templates/:id — update → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/marketing/email-templates/${templateId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ subjectEn: 'Updated Welcome {{name}}!' })
      .expect(200);

    expect(res.body.data.subjectEn).toBe('Updated Welcome {{name}}!');
  });

  it('POST /marketing/email-templates/:id/preview — preview with variables → 201', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/marketing/email-templates/${templateId}/preview`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ variables: { name: 'Ahmed', code: '1234' } })
      .expect(201);

    expect(res.body.data.subjectEn).toBe('Updated Welcome Ahmed!');
    expect(res.body.data.bodyHtmlEn).toContain('Welcome Ahmed');
    expect(res.body.data.bodyHtmlEn).toContain('Your code: 1234');
  });

  it('DELETE /marketing/email-templates/:id — delete → 200', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/marketing/email-templates/${templateId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.success).toBe(true);
  });

  it('GET /marketing/email-templates/:id — deleted → 404', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/marketing/email-templates/${templateId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });

  it('POST /marketing/email-templates — 401 without auth', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/marketing/email-templates')
      .set('X-Tenant-Slug', slug)
      .send({ name: 'test', subjectEn: 's', subjectAr: 's', bodyHtmlEn: 'b', bodyHtmlAr: 'b' })
      .expect(401);
  });
});
```

- [ ] **Step 2: Run test**

```bash
cd apps/api && npx vitest run test/email-templates.e2e-spec.ts --no-file-parallelism
```

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/email-templates.e2e-spec.ts
git commit -m "test(marketing): add e2e tests for email templates

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 10: E2e Tests — Banners

**Files:**
- Create: `apps/api/test/banners.e2e-spec.ts`

- [ ] **Step 1: Create the test file**

Create `apps/api/test/banners.e2e-spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { UserRole } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { JwtTokenService } from '../src/modules/auth/services/jwt-token.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Banners (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(new MockSmsAdapter())
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);
    const jwtService = app.get(JwtTokenService);

    slug = `banners-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Banner Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    const customerUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        email: `cust+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Banner Customer',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    customerToken = await jwtService.signAccessToken({
      sub: customerUser.id,
      tenantId,
      role: UserRole.CUSTOMER,
      clientApp: 'customer-mobile',
    });
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (tenant) {
      await prisma.banner.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await app.close();
  });

  let bannerId1: string;
  let bannerId2: string;

  it('POST /marketing/banners — create first banner → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/marketing/banners')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        titleEn: 'Summer Sale',
        titleAr: 'تخفيضات الصيف',
        imageUrl: 'https://cdn.example.com/summer.jpg',
        linkUrl: 'https://app.example.com/sale',
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      titleEn: 'Summer Sale',
      status: 'ACTIVE',
      position: 0,
    });
    bannerId1 = res.body.data.id;
  });

  it('POST /marketing/banners — create second banner → 201, position=1', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/marketing/banners')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        titleEn: 'Free Delivery',
        titleAr: 'توصيل مجاني',
        imageUrl: 'https://cdn.example.com/delivery.jpg',
      })
      .expect(201);

    expect(res.body.data.position).toBe(1);
    bannerId2 = res.body.data.id;
  });

  it('GET /marketing/banners — admin lists all → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/banners')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
    expect(res.body.meta.total).toBe(2);
  });

  it('GET /marketing/banners/active — customer gets active banners → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/banners/active')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
    expect(res.body.data[0].position).toBeLessThanOrEqual(res.body.data[1].position);
  });

  it('PATCH /marketing/banners/reorder — swap positions → 200', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/marketing/banners/reorder')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [
          { id: bannerId1, position: 1 },
          { id: bannerId2, position: 0 },
        ],
      })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/banners/active')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data[0].id).toBe(bannerId2);
  });

  it('PATCH /marketing/banners/:id — deactivate banner → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/marketing/banners/${bannerId2}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'INACTIVE' })
      .expect(200);

    expect(res.body.data.status).toBe('INACTIVE');
  });

  it('GET /marketing/banners/active — inactive banner excluded → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/banners/active')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].id).toBe(bannerId1);
  });

  it('DELETE /marketing/banners/:id — delete banner → 200', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/marketing/banners/${bannerId2}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.success).toBe(true);
  });

  it('POST /marketing/banners — 401 without auth', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/marketing/banners')
      .set('X-Tenant-Slug', slug)
      .send({ titleEn: 't', titleAr: 't', imageUrl: 'x' })
      .expect(401);
  });
});
```

- [ ] **Step 2: Run test**

```bash
cd apps/api && npx vitest run test/banners.e2e-spec.ts --no-file-parallelism
```

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/banners.e2e-spec.ts
git commit -m "test(marketing): add e2e tests for banners

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 11: E2e Tests — Campaigns

**Files:**
- Create: `apps/api/test/campaigns.e2e-spec.ts`

- [ ] **Step 1: Create the test file**

Create `apps/api/test/campaigns.e2e-spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { UserRole } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { JwtTokenService } from '../src/modules/auth/services/jwt-token.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Campaigns (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let templateId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(new MockSmsAdapter())
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);
    const jwtService = app.get(JwtTokenService);

    slug = `campaigns-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Campaign Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // Create some target users
    await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        email: `c1+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Customer One',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        email: `c2+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Customer Two',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });

    // Create email template for EMAIL campaigns
    const tplRes = await request(app.getHttpServer())
      .post('/api/v1/marketing/email-templates')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'campaign-tpl',
        subjectEn: 'Promo: {{title}}',
        subjectAr: 'عرض: {{title}}',
        bodyHtmlEn: '<p>{{body}}</p>',
        bodyHtmlAr: '<p>{{body}}</p>',
        variables: ['title', 'body'],
      })
      .expect(201);

    templateId = tplRes.body.data.id;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (tenant) {
      await prisma.notification.deleteMany({ where: { tenantId } });
      await prisma.campaign.deleteMany({ where: { tenantId } });
      await prisma.emailTemplate.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await app.close();
  });

  let pushCampaignId: string;
  let emailCampaignId: string;
  let scheduledCampaignId: string;

  it('POST /marketing/campaigns — create PUSH campaign → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/marketing/campaigns')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Summer Push',
        channel: 'PUSH',
        audience: 'ALL_CUSTOMERS',
        titleEn: 'Summer Sale is Here!',
        titleAr: 'تخفيضات الصيف وصلت!',
        bodyEn: 'Get 50% off on all orders this weekend only.',
        bodyAr: 'احصل على خصم 50% على جميع الطلبات هذا الأسبوع فقط.',
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      status: 'DRAFT',
      channel: 'PUSH',
      audience: 'ALL_CUSTOMERS',
    });
    pushCampaignId = res.body.data.id;
  });

  it('POST /marketing/campaigns — create EMAIL campaign → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/marketing/campaigns')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Summer Email',
        channel: 'EMAIL',
        audience: 'ALL_CUSTOMERS',
        titleEn: 'Summer Email Promo',
        titleAr: 'عرض صيفي بالإيميل',
        bodyEn: 'Check out our summer deals via email now.',
        bodyAr: 'تفقد عروضنا الصيفية عبر الإيميل الآن.',
        emailTemplateId: templateId,
      })
      .expect(201);

    emailCampaignId = res.body.data.id;
  });

  it('POST /marketing/campaigns — EMAIL without template → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/marketing/campaigns')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bad Email',
        channel: 'EMAIL',
        audience: 'ALL_USERS',
        titleEn: 'No Template Campaign',
        titleAr: 'حملة بدون قالب',
        bodyEn: 'This should fail because no template.',
        bodyAr: 'هذا يجب أن يفشل لأنه بدون قالب.',
      })
      .expect(400);
  });

  it('GET /marketing/campaigns — list → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/campaigns')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
    expect(res.body.meta.total).toBe(2);
  });

  it('GET /marketing/campaigns?channel=PUSH — filter → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/campaigns?channel=PUSH')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].channel).toBe('PUSH');
  });

  it('GET /marketing/campaigns/:id — detail → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/marketing/campaigns/${pushCampaignId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.name).toBe('Summer Push');
  });

  it('PATCH /marketing/campaigns/:id — update draft → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/marketing/campaigns/${pushCampaignId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Summer Push Updated' })
      .expect(200);

    expect(res.body.data.name).toBe('Summer Push Updated');
  });

  it('POST /marketing/campaigns/:id/send — send PUSH campaign → 200', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/marketing/campaigns/${pushCampaignId}/send`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('SENT');
    expect(res.body.data.sentAt).not.toBeNull();
    expect(res.body.data.recipientCount).toBeGreaterThanOrEqual(2);

    // Verify notifications were created
    const notifications = await prisma.notification.findMany({
      where: { tenantId, type: 'PROMOTION' },
    });
    expect(notifications.length).toBeGreaterThanOrEqual(2);
  });

  it('PATCH /marketing/campaigns/:id — cannot update SENT campaign → 400', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/marketing/campaigns/${pushCampaignId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Should Fail' })
      .expect(400);
  });

  // Schedule + cancel flow
  it('POST /marketing/campaigns — create for schedule test → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/marketing/campaigns')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Schedule Test',
        channel: 'PUSH',
        audience: 'ALL_USERS',
        titleEn: 'Scheduled Campaign Title',
        titleAr: 'عنوان حملة مجدولة',
        bodyEn: 'This campaign is scheduled for the future.',
        bodyAr: 'هذه الحملة مجدولة للمستقبل.',
      })
      .expect(201);

    scheduledCampaignId = res.body.data.id;
  });

  it('POST /marketing/campaigns/:id/schedule — schedule → 200', async () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    const res = await request(app.getHttpServer())
      .post(`/api/v1/marketing/campaigns/${scheduledCampaignId}/schedule`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ scheduledAt: future })
      .expect(200);

    expect(res.body.data.status).toBe('SCHEDULED');
    expect(res.body.data.scheduledAt).not.toBeNull();
  });

  it('POST /marketing/campaigns/:id/cancel — cancel scheduled → 200', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/marketing/campaigns/${scheduledCampaignId}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('CANCELLED');
    expect(res.body.data.cancelledAt).not.toBeNull();
  });

  it('POST /marketing/campaigns/:id/cancel — cancel non-scheduled → 400', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/marketing/campaigns/${pushCampaignId}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  it('POST /marketing/campaigns — 401 without auth', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/marketing/campaigns')
      .set('X-Tenant-Slug', slug)
      .send({
        name: 'Fail',
        channel: 'PUSH',
        audience: 'ALL_USERS',
        titleEn: 'No Auth Title Here',
        titleAr: 'عنوان بدون مصادقة',
        bodyEn: 'This should fail because no auth.',
        bodyAr: 'هذا يجب أن يفشل لأنه بدون مصادقة.',
      })
      .expect(401);
  });
});
```

- [ ] **Step 2: Run test**

```bash
cd apps/api && npx vitest run test/campaigns.e2e-spec.ts --no-file-parallelism
```

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/campaigns.e2e-spec.ts
git commit -m "test(marketing): add e2e tests for campaigns

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Task 12: Run Full Test Suite

- [ ] **Step 1: Run all tests**

```bash
cd apps/api && npx vitest run --no-file-parallelism
```

Expected: All tests pass (existing 483 + new marketing tests).

- [ ] **Step 2: Fix any failures**

If any existing tests fail, investigate and fix.

- [ ] **Step 3: Final commit if fixes needed**

```bash
git add -A
git commit -m "fix(marketing): resolve test regressions from schema changes

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

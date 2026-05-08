import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { UserRole } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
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

    // Create some target users for campaign audience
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

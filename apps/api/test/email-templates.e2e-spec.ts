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

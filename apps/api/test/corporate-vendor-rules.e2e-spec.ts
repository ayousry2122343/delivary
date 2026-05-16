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

describe('Corporate Vendor Rules (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let adminToken: string;
  let accountId: string;
  let vendorId: string;
  let ruleId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= 'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??= 'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER).useValue(mockSms).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    slug = `corp-rules-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'Vendor Rules Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);
    adminToken = signupRes.body.data.accessToken;

    const tenant = await prisma.tenant.findUnique({ where: { slug } });

    const vendor = await prisma.vendor.create({
      data: { tenantId: tenant!.id, nameEn: 'Test Vendor', nameAr: 'بائع تجريبي', slug: `vendor-${Date.now()}` },
    });
    vendorId = vendor.id;

    const acctRes = await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Rules Corp', billingEmail: 'b@r.com', contactPerson: 'A', contactEmail: 'a@r.com' })
      .expect(201);
    accountId = acctRes.body.data.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('POST /corporate/accounts/:id/vendor-rules — creates ALLOW rule', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/vendor-rules`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ vendorId, ruleType: 'ALLOW' })
      .expect(201);

    expect(res.body.data).toMatchObject({ vendorId, ruleType: 'ALLOW' });
    ruleId = res.body.data.id;
  });

  it('POST — cannot mix ALLOW and DENY', async () => {
    const vendor2 = await prisma.vendor.create({
      data: { tenantId: (await prisma.tenant.findUnique({ where: { slug } }))!.id, nameEn: 'V2', nameAr: 'ب2', slug: `v2-${Date.now()}` },
    });

    await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/vendor-rules`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ vendorId: vendor2.id, ruleType: 'DENY' })
      .expect(400);
  });

  it('GET /corporate/accounts/:id/vendor-rules — lists rules', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/vendor-rules`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].vendor).toBeDefined();
  });

  it('DELETE /corporate/accounts/:id/vendor-rules/:ruleId — removes rule', async () => {
    await request(app.getHttpServer())
      .delete(`/api/v1/corporate/accounts/${accountId}/vendor-rules/${ruleId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/vendor-rules`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(0);
  });
});

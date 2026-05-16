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

describe('Corporate Accounts (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let adminToken: string;
  let customerToken: string;
  let accountId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= 'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??= 'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(mockSms)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    slug = `corp-acct-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'Corp Accounts Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);

    adminToken = signupRes.body.data.accessToken;

    const custPhone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: custPhone, countryCode: 'EG' })
      .expect(202);

    const code = mockSms.sentMessages[mockSms.sentMessages.length - 1].body.match(/code is (\d{6})/)?.[1];
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code })
      .expect(200);

    customerToken = verifyRes.body.data.accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('POST /corporate/accounts — admin creates corporate account', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Acme Corp',
        billingEmail: 'billing@acme.com',
        contactPerson: 'John Doe',
        contactEmail: 'john@acme.com',
        monthlyBudgetCap: 50000,
        perOrderMaxAmount: 500,
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      name: 'Acme Corp',
      billingEmail: 'billing@acme.com',
      status: 'ACTIVE',
      paymentTerms: 'NET_30',
    });
    accountId = res.body.data.id;
  });

  it('GET /corporate/accounts — lists accounts with pagination', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /corporate/accounts/:id — returns account detail', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(accountId);
    expect(res.body.data.name).toBe('Acme Corp');
  });

  it('PATCH /corporate/accounts/:id — updates account', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Acme Corporation', paymentTerms: 'NET_60' })
      .expect(200);

    expect(res.body.data.name).toBe('Acme Corporation');
    expect(res.body.data.paymentTerms).toBe('NET_60');
  });

  it('PATCH /corporate/accounts/:id/status — suspends account', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(200);

    expect(res.body.data.status).toBe('SUSPENDED');
  });

  it('PATCH /corporate/accounts/:id/status — reactivates account', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE' })
      .expect(200);
  });

  it('GET /corporate/accounts — filter by status', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/corporate/accounts?status=ACTIVE')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    res.body.data.forEach((a: any) => expect(a.status).toBe('ACTIVE'));
  });

  it('POST /corporate/accounts — customer cannot create', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Nope', billingEmail: 'x@y.com', contactPerson: 'Z', contactEmail: 'z@y.com' })
      .expect(403);
  });
});

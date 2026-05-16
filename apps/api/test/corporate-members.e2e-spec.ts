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

describe('Corporate Members (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let adminToken: string;
  let customerToken: string;
  let customerId: string;
  let accountId: string;
  let memberId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= 'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??= 'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER).useValue(mockSms).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    slug = `corp-member-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'Corp Members Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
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
    customerId = verifyRes.body.data.user.id;

    const acctRes = await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Members Corp', billingEmail: 'b@m.com', contactPerson: 'A', contactEmail: 'a@m.com' })
      .expect(201);
    accountId = acctRes.body.data.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('POST /corporate/accounts/:id/members/invite — invites by email', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/members/invite`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ inviteEmail: 'employee@test.com', dailySpendingLimit: 100 })
      .expect(201);

    expect(res.body.data).toMatchObject({ status: 'INVITED', inviteEmail: 'employee@test.com', role: 'MEMBER' });
    expect(res.body.data.dailySpendingLimit).toBe(100);
  });

  it('POST /corporate/accounts/:id/members/invite — requires email or phone', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/members/invite`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(400);
  });

  it('POST /corporate/accounts/:id/members/link — links existing user', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/members/link`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: customerId, role: 'ADMIN', monthlySpendingLimit: 5000 })
      .expect(201);

    expect(res.body.data).toMatchObject({ status: 'ACTIVE', userId: customerId, role: 'ADMIN' });
    memberId = res.body.data.id;
  });

  it('POST /corporate/accounts/:id/members/link — duplicate returns conflict', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/members/link`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: customerId })
      .expect(409);
  });

  it('GET /corporate/accounts/:id/members — lists members', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/members`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
  });

  it('PATCH /corporate/accounts/:id/members/:memberId — updates limits', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}/members/${memberId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dailySpendingLimit: 200, weeklySpendingLimit: 1000 })
      .expect(200);

    expect(res.body.data.dailySpendingLimit).toBe(200);
    expect(res.body.data.weeklySpendingLimit).toBe(1000);
  });

  it('PATCH /corporate/accounts/:id/members/:memberId/status — suspends member', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}/members/${memberId}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(200);

    expect(res.body.data.status).toBe('SUSPENDED');
  });

  it('GET /corporate/accounts/:id/members?status=ACTIVE — filters by status', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/members?status=ACTIVE`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    res.body.data.forEach((m: any) => expect(m.status).toBe('ACTIVE'));
  });

  it('POST /corporate/accept-invite — customer accepts pending invite', async () => {
    const custPhone2 = `+2013${Date.now().toString().slice(-8)}`;
    const otpRes2 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: custPhone2, countryCode: 'EG' })
      .expect(202);

    const code2 = mockSms.sentMessages[mockSms.sentMessages.length - 1].body.match(/code is (\d{6})/)?.[1];
    const verifyRes2 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes2.body.data.challengeId, code: code2 })
      .expect(200);

    const cust2Token = verifyRes2.body.data.accessToken;

    await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/members/invite`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ invitePhone: custPhone2 })
      .expect(201);

    const acceptRes = await request(app.getHttpServer())
      .post('/api/v1/corporate/accept-invite')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${cust2Token}`)
      .expect(201);

    expect(acceptRes.body.data.status).toBe('ACTIVE');
    expect(acceptRes.body.data.userId).toBe(verifyRes2.body.data.user.id);
  });
});

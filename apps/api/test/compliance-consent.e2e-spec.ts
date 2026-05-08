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

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) throw new Error(`Could not extract OTP code from: ${body}`);
  return match[1];
}

describe('Compliance — Consent (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let customerToken: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(mockSms)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    slug = `consent-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Consent Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;

    const phone = `+2013${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone, countryCode: 'EG' })
      .expect(202);

    const code = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code })
      .expect(200);

    customerToken = verifyRes.body.data.accessToken;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.consentRecord.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  it('POST /compliance/consent — accept terms of service → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/compliance/consent')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'TERMS_OF_SERVICE', version: 'v1.0' })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      type: 'TERMS_OF_SERVICE',
      version: 'v1.0',
      revokedAt: null,
    });
  });

  it('POST /compliance/consent — accept privacy policy → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/compliance/consent')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'PRIVACY_POLICY', version: 'v1.0' })
      .expect(201);

    expect(res.body.data.type).toBe('PRIVACY_POLICY');
  });

  it('POST /compliance/consent — duplicate consent → 409', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/compliance/consent')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'TERMS_OF_SERVICE', version: 'v1.0' })
      .expect(409);
  });

  it('GET /compliance/consent/me — list my consents → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/consent/me')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(2);
  });

  it('DELETE /compliance/consent/:type — revoke consent → 200', async () => {
    const res = await request(app.getHttpServer())
      .delete('/api/v1/compliance/consent/TERMS_OF_SERVICE')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.revokedAt).not.toBeNull();
  });

  it('DELETE /compliance/consent/:type — revoke already revoked → 404', async () => {
    await request(app.getHttpServer())
      .delete('/api/v1/compliance/consent/TERMS_OF_SERVICE')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(404);
  });

  it('POST /compliance/consent — re-accept after revoke with new version → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/compliance/consent')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'TERMS_OF_SERVICE', version: 'v2.0' })
      .expect(201);

    expect(res.body.data.version).toBe('v2.0');
  });

  it('POST /compliance/consent — 401 without auth', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/compliance/consent')
      .set('X-Tenant-Slug', slug)
      .send({ type: 'MARKETING_EMAILS', version: 'v1.0' })
      .expect(401);
  });
});

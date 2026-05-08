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

describe('Compliance — GDPR Data Requests (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let customerId: string;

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

    slug = `gdpr-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'GDPR Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    const phone = `+2014${Date.now().toString().slice(-8)}`;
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
    customerId = verifyRes.body.data.user.id;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.dataRequest.deleteMany({ where: { tenantId } });
      await prisma.consentRecord.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  let exportRequestId: string;

  it('POST /compliance/data-requests/export — customer requests export → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/compliance/data-requests/export')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      type: 'EXPORT',
      status: 'PENDING',
      userId: customerId,
    });

    exportRequestId = res.body.data.id;
  });

  it('POST /compliance/data-requests/export — duplicate while pending → 409', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/compliance/data-requests/export')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(409);
  });

  it('GET /compliance/data-requests — admin lists requests → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/data-requests')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /compliance/data-requests?status=PENDING — filter by status', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/data-requests?status=PENDING')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.every((r: { status: string }) => r.status === 'PENDING')).toBe(true);
  });

  it('POST /compliance/data-requests/:id/process — admin processes export → 200', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/compliance/data-requests/${exportRequestId}/process`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('COMPLETED');
    expect(res.body.data.completedAt).not.toBeNull();
    expect(res.body.data.resultUrl).not.toBeNull();
  });

  it('POST /compliance/data-requests/:id/process — already processed → 404', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/compliance/data-requests/${exportRequestId}/process`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });

  let deletionRequestId: string;

  it('POST /compliance/data-requests/deletion — customer requests deletion → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/compliance/data-requests/deletion')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    expect(res.body.data).toMatchObject({
      type: 'DELETION',
      status: 'PENDING',
    });

    deletionRequestId = res.body.data.id;
  });

  it('POST /compliance/data-requests/:id/process — admin processes deletion (anonymization) → 200', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/compliance/data-requests/${deletionRequestId}/process`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('COMPLETED');

    const user = await prisma.user.findUnique({ where: { id: customerId } });
    expect(user?.fullName).toBe('[DELETED]');
    expect(user?.email).toBeNull();
    expect(user?.phone).toBeNull();
    expect(user?.passwordHash).toBeNull();
    expect(user?.deletedAt).not.toBeNull();
  });

  it('POST /compliance/data-requests/export — 401 without auth', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/compliance/data-requests/export')
      .set('X-Tenant-Slug', slug)
      .expect(401);
  });
});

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

describe('Wallet (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let walletId: string;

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

    // 1. Create tenant
    slug = `wal-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Wallet Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create customer via OTP
    const phone = `+2012${Date.now().toString().slice(-8)}`;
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
      await prisma.walletTransaction.deleteMany({ where: { wallet: { tenantId } } });
      await prisma.walletAccount.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  it('POST /wallet — create customer wallet → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/wallet')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'CUSTOMER' })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      tenantId,
      type: 'CUSTOMER',
      balance: 0,
      currency: 'EGP',
      isActive: true,
    });

    walletId = res.body.data.id;
  });

  it('POST /wallet/top-up — top up 500 EGP → 200', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/wallet/top-up')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ amount: 500, note: 'Initial top-up' })
      .expect(200);

    expect(res.body.data).toMatchObject({
      type: 'CREDIT',
      reason: 'TOP_UP',
      amount: 500,
      balanceBefore: 0,
      balanceAfter: 500,
    });
  });

  it('GET /wallet/CUSTOMER — check balance → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/wallet/CUSTOMER')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.balance).toBe(500);
  });

  it('GET /wallet — list my wallets → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/wallet')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('POST /wallet/admin/debit — admin debits 100 → 200', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/wallet/admin/debit')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        walletId,
        amount: 100,
        reason: 'ADJUSTMENT',
        note: 'Test admin debit',
      })
      .expect(200);

    expect(res.body.data).toMatchObject({
      type: 'DEBIT',
      reason: 'ADJUSTMENT',
      amount: 100,
      balanceBefore: 500,
      balanceAfter: 400,
    });
  });

  it('POST /wallet/admin/credit — admin credits 50 → 200', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/wallet/admin/credit')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        walletId,
        amount: 50,
        reason: 'CASHBACK',
        note: 'Promotional cashback',
      })
      .expect(200);

    expect(res.body.data).toMatchObject({
      type: 'CREDIT',
      reason: 'CASHBACK',
      amount: 50,
      balanceBefore: 400,
      balanceAfter: 450,
    });
  });

  it('GET /wallet/CUSTOMER/transactions — transaction history → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/wallet/CUSTOMER/transactions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(3);
    expect(res.body.meta.total).toBe(3);
  });

  it('POST /wallet/admin/debit — insufficient balance → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/wallet/admin/debit')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        walletId,
        amount: 9999,
        reason: 'ADJUSTMENT',
      })
      .expect(400);
  });
});

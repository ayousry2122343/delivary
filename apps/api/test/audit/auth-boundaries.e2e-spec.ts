import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) throw new Error(`Could not extract OTP code from: ${body}`);
  return match[1];
}

describe('Audit — Auth Boundaries (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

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

    // 1. Create tenant + TENANT_ADMIN
    slug = `auth-bnd-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Auth Boundaries Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create CUSTOMER via OTP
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
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  // ─────────────────────────────────────────────────────────
  //  401 — unauthenticated access
  // ─────────────────────────────────────────────────────────

  describe('401 — unauthenticated access', () => {
    it('GET /cart without auth → 401', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/cart')
        .set('X-Tenant-Slug', slug)
        .expect(401);
    });

    it('POST /cart/items without auth → 401', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('X-Tenant-Slug', slug)
        .send({ vendorId: 'x', productId: 'x', quantity: 1 })
        .expect(401);
    });

    it('GET /catalog/products without auth → 401', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/catalog/products')
        .set('X-Tenant-Slug', slug)
        .expect(401);
    });

    it('POST /catalog/categories without auth → 401', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/catalog/categories')
        .set('X-Tenant-Slug', slug)
        .send({ nameEn: 'Test', nameAr: 'تست', vendorId: 'x' })
        .expect(401);
    });

    it('GET /customers/me/addresses without auth → 401', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slug)
        .expect(401);
    });

    it('POST /dispatch without auth → 401', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/dispatch')
        .set('X-Tenant-Slug', slug)
        .send({ orderId: 'x' })
        .expect(401);
    });

    it('GET /drivers without auth → 401', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/drivers')
        .set('X-Tenant-Slug', slug)
        .expect(401);
    });

    it('GET /notifications without auth → 401', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('X-Tenant-Slug', slug)
        .expect(401);
    });

    it('GET /orders without auth → 401', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/orders')
        .set('X-Tenant-Slug', slug)
        .expect(401);
    });

    it('POST /payments without auth → 401', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/payments')
        .set('X-Tenant-Slug', slug)
        .send({ orderId: 'x', gateway: 'COD' })
        .expect(401);
    });

    it('GET /promotions without auth → 401', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/promotions')
        .set('X-Tenant-Slug', slug)
        .expect(401);
    });

    it('GET /reviews without auth → 401', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/reviews')
        .set('X-Tenant-Slug', slug)
        .expect(401);
    });

    it('GET /wallet without auth → 401', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/wallet')
        .set('X-Tenant-Slug', slug)
        .expect(401);
    });

    it('GET /search without auth → 401', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/search?q=pizza')
        .set('X-Tenant-Slug', slug)
        .expect(401);
    });
  });

  // ─────────────────────────────────────────────────────────
  //  403 — role escalation
  // ─────────────────────────────────────────────────────────

  describe('403 — role escalation', () => {
    // Cart — CUSTOMER only
    it('POST /cart/items as TENANT_ADMIN → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ vendorId: 'x', productId: 'x', quantity: 1 })
        .expect(403);
    });

    it('GET /cart as TENANT_ADMIN → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/cart')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    // Customers — CUSTOMER only
    it('GET /customers/me/addresses as TENANT_ADMIN → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    it('POST /customers/me/favorites as TENANT_ADMIN → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/customers/me/favorites')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ vendorId: 'x' })
        .expect(403);
    });

    // Orders — mixed roles
    it('POST /orders as TENANT_ADMIN → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ cartId: 'x', paymentMethod: 'COD' })
        .expect(403);
    });

    it('GET /orders/admin as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/orders/admin')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);
    });

    it('POST /orders/:id/cancel as TENANT_ADMIN → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/orders/clxxxxxxxxxxxxxxxxx/cancel')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    // Dispatch — TENANT_ADMIN only (most endpoints)
    it('POST /dispatch as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/dispatch')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ orderId: 'x' })
        .expect(403);
    });

    it('GET /dispatch as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/dispatch')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);
    });

    // Notifications — admin endpoints
    it('POST /notifications/admin/send as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/notifications/admin/send')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ userId: 'x', title: 'x', body: 'x' })
        .expect(403);
    });

    // Payments — admin endpoints
    it('GET /payments as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/payments')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);
    });

    it('POST /payments/:id/refund as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/payments/clxxxxxxxxxxxxxxxxx/refund')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);
    });

    // Promotions — admin CRUD
    it('POST /promotions as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/promotions')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ code: 'HACK', discountType: 'PERCENTAGE', discountValue: 100 })
        .expect(403);
    });

    // Reviews — admin-only list
    it('GET /reviews as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/reviews')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);
    });

    // Wallet — admin endpoints
    it('POST /wallet/admin/credit as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/wallet/admin/credit')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ userId: 'x', amount: 9999, walletType: 'CUSTOMER', reason: 'hack' })
        .expect(403);
    });

    it('POST /wallet/admin/debit as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/wallet/admin/debit')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ userId: 'x', amount: 9999, walletType: 'CUSTOMER', reason: 'hack' })
        .expect(403);
    });

    // Analytics — admin/vendor/driver only
    it('GET /analytics/dashboard as CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/analytics/dashboard')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);
    });
  });
});

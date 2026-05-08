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

describe('Promotions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let vendorId: string;
  let orderId: string;
  let promotionId: string;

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
    slug = `promo-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Promotions Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create vendor + category + product
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Promo Vendor', nameAr: 'مطعم' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Food', nameAr: 'طعام', vendorId })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Burger',
        nameAr: 'برجر',
        categoryId: catRes.body.data.id,
        vendorId,
        basePrice: 200,
      })
      .expect(201);

    const productId = (
      await request(app.getHttpServer())
        .get('/api/v1/catalog/products')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
    ).body.data[0].id;

    // 3. Create customer via OTP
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

    // 4. Create cart + order
    const cartRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId, productId, quantity: 2 })
      .expect(201);

    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ cartId: cartRes.body.data.id, paymentMethod: 'COD' })
      .expect(201);
    orderId = orderRes.body.data.id;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.couponUsage.deleteMany({ where: { promotion: { tenantId } } });
      await prisma.promotion.deleteMany({ where: { tenantId } });
      await prisma.orderStatusHistory.deleteMany({ where: { order: { tenantId } } });
      await prisma.orderItem.deleteMany({ where: { order: { tenantId } } });
      await prisma.order.deleteMany({ where: { tenantId } });
      await prisma.cartItem.deleteMany({ where: { cart: { tenantId } } });
      await prisma.cart.deleteMany({ where: { tenantId } });
      await prisma.product.deleteMany({ where: { tenantId } });
      await prisma.category.deleteMany({ where: { tenantId } });
      await prisma.vendorBranch.deleteMany({ where: { vendor: { tenantId } } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  it('POST /promotions — admin creates promotion → 201', async () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString();

    const res = await request(app.getHttpServer())
      .post('/api/v1/promotions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'TESTPROMO25',
        type: 'PERCENTAGE',
        discountValue: 25,
        startsAt: yesterday,
        expiresAt: nextMonth,
        maxUsageTotal: 100,
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      code: 'TESTPROMO25',
      type: 'PERCENTAGE',
      status: 'DRAFT',
      discountValue: 25,
      tenantId,
    });

    promotionId = res.body.data.id;
  });

  it('PATCH /promotions/:id — update to ACTIVE → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/promotions/${promotionId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE' })
      .expect(200);

    expect(res.body.data.status).toBe('ACTIVE');
  });

  it('GET /promotions — admin list → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/promotions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /promotions/:id — admin detail → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/promotions/${promotionId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(promotionId);
    expect(res.body.data.code).toBe('TESTPROMO25');
  });

  it('POST /promotions/validate — customer validates coupon → 200', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/promotions/validate')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'TESTPROMO25', orderId })
      .expect(200);

    expect(res.body.data.valid).toBe(true);
    expect(res.body.data.discount).toBeGreaterThan(0);
  });

  it('POST /promotions/validate — invalid code → 200 with valid=false', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/promotions/validate')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'NONEXISTENT', orderId })
      .expect(200);

    expect(res.body.data.valid).toBe(false);
  });

  it('POST /promotions/validate — expired coupon → 200 with valid=false', async () => {
    const pastStart = new Date(Date.now() - 60 * 86400000).toISOString();
    const pastEnd = new Date(Date.now() - 1 * 86400000).toISOString();

    const createRes = await request(app.getHttpServer())
      .post('/api/v1/promotions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'EXPIRED50',
        type: 'FIXED_AMOUNT',
        discountValue: 50,
        startsAt: pastStart,
        expiresAt: pastEnd,
        maxUsageTotal: 10,
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/promotions/${createRes.body.data.id}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE' })
      .expect(200);

    const res = await request(app.getHttpServer())
      .post('/api/v1/promotions/validate')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'EXPIRED50', orderId })
      .expect(200);

    expect(res.body.data.valid).toBe(false);
    expect(res.body.data.reason).toMatch(/expired/i);
  });

  it('PATCH /promotions/:id — update discount value → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/promotions/${promotionId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ discountValue: 50 })
      .expect(200);

    expect(res.body.data.discountValue).toBe(50);
  });
});

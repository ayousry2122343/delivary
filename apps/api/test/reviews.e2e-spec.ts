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

describe('Reviews (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let vendorId: string;
  let productId: string;
  let orderId: string;
  let reviewId: string;
  let undeliveredOrderId: string;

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
    slug = `rev-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Reviews Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create vendor
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Review Vendor', nameAr: 'مطعم' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    // 3. Create category + product
    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Food', nameAr: 'طعام', vendorId })
      .expect(201);

    const prodRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Burger',
        nameAr: 'برجر',
        categoryId: catRes.body.data.id,
        vendorId,
        basePrice: 100,
      })
      .expect(201);
    productId = prodRes.body.data.id;

    // 4. Create customer via OTP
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

    // 5. Create cart → order (COD)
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

    // 6. Walk order through state machine to DELIVERED (admin bypasses validation)
    const statuses = ['ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP', 'ON_THE_WAY', 'DELIVERED'];
    for (const status of statuses) {
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/${orderId}/status`)
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status })
        .expect(200);
    }

    // 7. Create a second order that stays PENDING (for non-delivered test)
    const cart2Res = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId, productId, quantity: 1 })
      .expect(201);

    const order2Res = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ cartId: cart2Res.body.data.id, paymentMethod: 'COD' })
      .expect(201);
    undeliveredOrderId = order2Res.body.data.id;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.review.deleteMany({ where: { tenantId } });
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

  it('POST /reviews — customer creates review → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId,
        vendorId,
        foodRating: 5,
        packagingRating: 4,
        deliveryRating: 5,
        comment: 'Great food!',
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      orderId,
      vendorId,
      foodRating: 5,
      packagingRating: 4,
      deliveryRating: 5,
      comment: 'Great food!',
      isVisible: true,
    });
    expect(res.body.data.overallRating).toBeCloseTo(4.67, 1);

    reviewId = res.body.data.id;
  });

  it('POST /reviews — duplicate review → 409', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId,
        vendorId,
        foodRating: 3,
        comment: 'Duplicate attempt',
      })
      .expect(409);
  });

  it('GET /reviews/vendor/:vendorId — get vendor reviews → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/reviews/vendor/${vendorId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /reviews/vendor/:vendorId/stats — vendor stats → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/reviews/vendor/${vendorId}/stats`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.avgRating).toBeGreaterThan(0);
    expect(res.body.data.totalRatings).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.data.distribution).toBe('object');
  });

  it('GET /reviews — admin list all → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/reviews')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('PATCH /reviews/:id/visibility — admin toggle visibility off → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/reviews/${reviewId}/visibility`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.isVisible).toBe(false);
  });

  it('PATCH /reviews/:id/visibility — toggle back on → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/reviews/${reviewId}/visibility`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.isVisible).toBe(true);
  });

  it('POST /reviews — non-delivered order → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: undeliveredOrderId,
        vendorId,
        foodRating: 3,
      })
      .expect(400);
  });
});

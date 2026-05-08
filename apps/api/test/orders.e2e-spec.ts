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

describe('Orders (e2e)', () => {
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
    slug = `orders-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Orders Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create vendor + product
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Shawarma King', nameAr: 'ملك الشاورما' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Wraps', nameAr: 'لفائف', vendorId })
      .expect(201);

    const prodRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Chicken Shawarma',
        nameAr: 'شاورما فراخ',
        categoryId: catRes.body.data.id,
        vendorId,
        basePrice: 35.00,
      })
      .expect(201);
    productId = prodRes.body.data.id;

    // 3. Create CUSTOMER via OTP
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
      await prisma.orderStatusHistory.deleteMany({ where: { order: { tenantId } } });
      await prisma.orderItem.deleteMany({ where: { order: { tenantId } } });
      await prisma.order.deleteMany({ where: { tenantId } });
      await prisma.cartItem.deleteMany({ where: { cart: { tenantId } } });
      await prisma.cart.deleteMany({ where: { tenantId } });
      await prisma.productAvailability.deleteMany({ where: { product: { tenantId } } });
      await prisma.modifier.deleteMany({ where: { group: { product: { tenantId } } } });
      await prisma.modifierGroup.deleteMany({ where: { product: { tenantId } } });
      await prisma.productImage.deleteMany({ where: { product: { tenantId } } });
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

  it('POST /orders — create order from cart → 201', async () => {
    // First add item to cart
    const cartRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId, productId, quantity: 3 })
      .expect(201);

    const cartId = cartRes.body.data.id;

    // Create order from cart
    const res = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        cartId,
        paymentMethod: 'COD',
        specialNotes: 'Extra garlic sauce',
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      tenantId,
      orderNumber: expect.stringMatching(/^ORD-/),
      vendorId,
      status: 'PENDING',
      paymentMethod: 'COD',
      subtotal: 105.00,
      currency: 'EGP',
      specialNotes: 'Extra garlic sauce',
    });
    expect(res.body.data.tax).toBeGreaterThan(0);
    expect(res.body.data.total).toBeGreaterThan(res.body.data.subtotal);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.statusHistory).toHaveLength(1);
    expect(res.body.data.statusHistory[0]).toMatchObject({
      fromStatus: null,
      toStatus: 'PENDING',
    });

    orderId = res.body.data.id;
  });

  it('GET /orders — list my orders → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/orders')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /orders/:id — get order detail → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(orderId);
    expect(res.body.data.items.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.statusHistory.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /orders/admin — admin list all orders → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/orders/admin')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('PATCH /orders/:id/status — PENDING → ACCEPTED → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACCEPTED', note: 'Order confirmed' })
      .expect(200);

    expect(res.body.data.status).toBe('ACCEPTED');
    expect(res.body.data.acceptedAt).toBeTruthy();
    expect(res.body.data.statusHistory.length).toBeGreaterThanOrEqual(2);
  });

  it('PATCH /orders/:id/status — ACCEPTED → PREPARING → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PREPARING' })
      .expect(200);

    expect(res.body.data.status).toBe('PREPARING');
  });

  it('PATCH /orders/:id/status — admin can override state machine → 200', async () => {
    // Admin bypasses state machine — PREPARING → READY directly
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'READY' })
      .expect(200);

    expect(res.body.data.status).toBe('READY');
  });

  it('POST /orders/:id/cancel — cancel non-cancellable order → 400', async () => {
    // Order is PREPARING — customers can only cancel PENDING or ACCEPTED
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(400);
  });

  it('POST /orders/:id/cancel — cancel PENDING order → 200', async () => {
    // Create a new order to cancel
    const cartRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId, productId, quantity: 1 })
      .expect(201);

    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ cartId: cartRes.body.data.id, paymentMethod: 'COD' })
      .expect(201);

    const cancelRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderRes.body.data.id}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(cancelRes.body.data.status).toBe('CANCELLED');
    expect(cancelRes.body.data.cancelledAt).toBeTruthy();
    expect(cancelRes.body.data.cancelReason).toBe('Cancelled by customer');
  });
});

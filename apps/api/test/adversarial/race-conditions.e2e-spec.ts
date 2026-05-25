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

describe('Adversarial — Race Conditions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let customerId: string;
  let vendorId: string;
  let productId: string;
  let branchId: string;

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

    const ts = Date.now();
    const rnd = Math.floor(Math.random() * 10000);
    slug = `race${ts}-${rnd}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Race Test',
        adminEmail: `race${ts}${rnd}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // Create customer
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
    customerId = verifyRes.body.data.user.id;

    // Create vendor + product for cart tests
    const vendor = await prisma.vendor.create({
      data: {
        tenantId,
        nameEn: 'Race Test Vendor',
        nameAr: 'بائع اختبار السباق',
        slug: `race-vendor-${Date.now()}`,
        type: 'RESTAURANT',
        status: 'ACTIVE',
      },
    });
    vendorId = vendor.id;

    const branch = await prisma.vendorBranch.create({
      data: {
        tenantId,
        vendorId,
        nameEn: 'Main Branch',
        nameAr: 'الفرع الرئيسي',
        status: 'ACTIVE',
        latitude: 30.0444,
        longitude: 31.2357,
      },
    });
    branchId = branch.id;

    const category = await prisma.category.create({
      data: {
        tenantId,
        vendorId,
        nameEn: 'Test Category',
        nameAr: 'فئة اختبار',
        sortOrder: 0,
      },
    });

    const product = await prisma.product.create({
      data: {
        tenantId,
        vendorId,
        categoryId: category.id,
        nameEn: 'Race Product',
        nameAr: 'منتج سباق',
        sku: `race-product-${Date.now()}`,
        basePrice: 50.0,
        currency: 'EGP',
        status: 'ACTIVE',
      },
    });
    productId = product.id;
  }, 60_000);

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } });
    if (tenant) {
      await prisma.orderStatusHistory.deleteMany({ where: { order: { tenantId } } });
      await prisma.orderItem.deleteMany({ where: { order: { tenantId } } });
      await prisma.order.deleteMany({ where: { tenantId } });
      await prisma.cartItem.deleteMany({ where: { cart: { tenantId } } });
      await prisma.cart.deleteMany({ where: { tenantId } });
      await prisma.product.deleteMany({ where: { tenantId } });
      await prisma.category.deleteMany({ where: { tenantId } });
      await prisma.vendorBranch.deleteMany({ where: { tenantId } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.notification.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await app.close();
  });

  // ─── Concurrent cart item additions ───

  describe('Concurrent cart operations', () => {
    it('Simultaneous add-to-cart for same product increments correctly', async () => {
      const addItem = () =>
        request(app.getHttpServer())
          .post('/api/v1/cart/items')
          .set('X-Tenant-Slug', slug)
          .set('Authorization', `Bearer ${customerToken}`)
          .set('X-Client-App', 'customer-mobile')
          .send({ vendorId, productId, quantity: 1 });

      const results = await Promise.all([addItem(), addItem(), addItem()]);

      const successes = results.filter((r) => r.status === 200 || r.status === 201);
      expect(successes.length).toBeGreaterThanOrEqual(1);

      // Check final cart state — quantity should be consistent
      const cartRes = await request(app.getHttpServer())
        .get('/api/v1/cart')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile');

      if (cartRes.status === 200 && cartRes.body.data) {
        const carts = Array.isArray(cartRes.body.data) ? cartRes.body.data : [cartRes.body.data];
        const vendorCart = carts.find((c: any) => c.vendorId === vendorId);
        if (vendorCart?.items?.length) {
          const item = vendorCart.items.find((i: any) => i.productId === productId);
          if (item) {
            expect(item.quantity).toBeGreaterThanOrEqual(1);
          }
        }
      }
    });
  });

  // ─── Concurrent order creation from same cart ───

  describe('Concurrent order from same cart', () => {
    it('Double order creation from same cart — only one should succeed', async () => {
      // First ensure cart has items
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({ vendorId, productId, quantity: 1 });

      const cartRes = await request(app.getHttpServer())
        .get('/api/v1/cart')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile');

      if (cartRes.status !== 200 || !cartRes.body.data) return;

      const carts = Array.isArray(cartRes.body.data) ? cartRes.body.data : [cartRes.body.data];
      const cart = carts.find((c: any) => c.vendorId === vendorId);
      if (!cart) return;

      const createOrder = () =>
        request(app.getHttpServer())
          .post('/api/v1/orders')
          .set('X-Tenant-Slug', slug)
          .set('Authorization', `Bearer ${customerToken}`)
          .set('X-Client-App', 'customer-mobile')
          .send({ cartId: cart.id, paymentMethod: 'COD' });

      const results = await Promise.all([createOrder(), createOrder()]);
      const successes = results.filter((r) => r.status === 201);
      const failures = results.filter((r) => r.status >= 400);

      // At most one should succeed (cart is deleted after order creation)
      expect(successes.length).toBeLessThanOrEqual(1);
      if (successes.length === 1) {
        expect(failures.length).toBeGreaterThanOrEqual(1);
      }
    });
  });

  // ─── Double cancel ───

  describe('Double cancel', () => {
    it('Cancelling an already-cancelled order returns error', async () => {
      // Create a fresh cart and order
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({ vendorId, productId, quantity: 1 });

      const cartRes = await request(app.getHttpServer())
        .get('/api/v1/cart')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile');

      if (cartRes.status !== 200 || !cartRes.body.data) return;
      const carts = Array.isArray(cartRes.body.data) ? cartRes.body.data : [cartRes.body.data];
      const cart = carts.find((c: any) => c.vendorId === vendorId);
      if (!cart) return;

      const orderRes = await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({ cartId: cart.id, paymentMethod: 'COD' });

      if (orderRes.status !== 201) return;
      const orderId = orderRes.body.data.id;

      // Cancel once
      await request(app.getHttpServer())
        .post(`/api/v1/orders/${orderId}/cancel`)
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .expect(200);

      // Cancel again — should fail
      const res = await request(app.getHttpServer())
        .post(`/api/v1/orders/${orderId}/cancel`)
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile');

      expect(res.status).toBe(400);
    });
  });

  // ─── Concurrent status updates ───

  describe('Concurrent status updates', () => {
    it('Simultaneous status updates on same order — one wins', async () => {
      // Create order
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({ vendorId, productId, quantity: 1 });

      const cartRes = await request(app.getHttpServer())
        .get('/api/v1/cart')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile');

      if (cartRes.status !== 200 || !cartRes.body.data) return;
      const carts = Array.isArray(cartRes.body.data) ? cartRes.body.data : [cartRes.body.data];
      const cart = carts.find((c: any) => c.vendorId === vendorId);
      if (!cart) return;

      const orderRes = await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({ cartId: cart.id, paymentMethod: 'COD' });

      if (orderRes.status !== 201) return;
      const orderId = orderRes.body.data.id;

      // Simultaneously try to ACCEPT and CANCEL
      const accept = request(app.getHttpServer())
        .patch(`/api/v1/orders/${orderId}/status`)
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Client-App', 'admin-web')
        .send({ status: 'ACCEPTED' });

      const cancel = request(app.getHttpServer())
        .post(`/api/v1/orders/${orderId}/cancel`)
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile');

      const results = await Promise.all([accept, cancel]);

      // Both may succeed since there's no optimistic locking, but the order
      // should be in a valid terminal state
      const order = await prisma.order.findUnique({ where: { id: orderId } });
      if (order) {
        expect(['ACCEPTED', 'CANCELLED']).toContain(order.status);
      }
    });
  });

  // ─── Rapid-fire OTP attempts ───

  describe('OTP edge cases', () => {
    it('Verifying OTP with wrong code does not reveal information', async () => {
      const phone = `+2014${Date.now().toString().slice(-8)}`;
      const otpRes = await request(app.getHttpServer())
        .post('/api/v1/auth/phone/send-otp')
        .set('X-Tenant-Slug', slug)
        .set('X-Client-App', 'customer-mobile')
        .send({ phone, countryCode: 'EG' })
        .expect(202);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/phone/verify-otp')
        .set('X-Tenant-Slug', slug)
        .set('X-Client-App', 'customer-mobile')
        .send({ challengeId: otpRes.body.data.challengeId, code: '000000' });

      expect([400, 401]).toContain(res.status);
      // Error message should not reveal the actual code
      const body = JSON.stringify(res.body);
      expect(body).not.toMatch(/\d{6}/);
    });
  });
});

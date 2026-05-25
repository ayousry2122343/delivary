import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { UserRole } from '@prisma/client';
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

describe('Order State Machine — Comprehensive (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let vendorToken: string;
  let vendorId: string;
  let productId: string;

  async function createOrder(): Promise<string> {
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

    return orderRes.body.data.id;
  }

  async function advanceToStatus(orderId: string, targetStatus: string): Promise<void> {
    const path: string[] = {
      PENDING: [],
      ACCEPTED: ['ACCEPTED'],
      PREPARING: ['ACCEPTED', 'PREPARING'],
      READY: ['ACCEPTED', 'PREPARING', 'READY'],
      PICKED_UP: ['ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP'],
      ON_THE_WAY: ['ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP', 'ON_THE_WAY'],
      DELIVERED: ['ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP', 'ON_THE_WAY', 'DELIVERED'],
      CANCELLED: ['CANCELLED'],
      REFUNDED: ['ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP', 'ON_THE_WAY', 'DELIVERED', 'REFUNDED'],
    }[targetStatus] ?? [];

    for (const status of path) {
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/${orderId}/status`)
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status })
        .expect(200);
    }
  }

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
    slug = `osm-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'State Machine Test',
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
      .send({ nameEn: 'SM Vendor', nameAr: 'بائع' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Cat', nameAr: 'فئة', vendorId })
      .expect(201);

    const prodRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'SM Product',
        nameAr: 'منتج',
        categoryId: catRes.body.data.id,
        vendorId,
        basePrice: 25,
      })
      .expect(201);
    productId = prodRes.body.data.id;

    // 3. Create CUSTOMER via OTP
    const custPhone = `+2012${Date.now().toString().slice(-8)}`;
    const custOtp = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: custPhone, countryCode: 'EG' })
      .expect(202);

    const custCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const custVerify = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: custOtp.body.data.challengeId, code: custCode })
      .expect(200);
    customerToken = custVerify.body.data.accessToken;

    // 4. Create VENDOR_OWNER via OTP, update role, re-auth
    const vendorPhone = `+2013${Date.now().toString().slice(-8)}`;
    const vOtp1 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: vendorPhone, countryCode: 'EG' })
      .expect(202);

    const vCode1 = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const vVerify1 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: vOtp1.body.data.challengeId, code: vCode1 })
      .expect(200);

    const vendorUserId = vVerify1.body.data.user.id;

    await prisma.user.update({
      where: { id: vendorUserId },
      data: { role: UserRole.VENDOR_OWNER },
    });
    await prisma.vendor.update({
      where: { id: vendorId },
      data: { ownerId: vendorUserId },
    });

    // Re-auth to get token with VENDOR_OWNER role
    const vOtp2 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: vendorPhone, countryCode: 'EG' })
      .expect(202);

    const vCode2 = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const vVerify2 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: vOtp2.body.data.challengeId, code: vCode2 })
      .expect(200);
    vendorToken = vVerify2.body.data.accessToken;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.orderPrescription.deleteMany({ where: { order: { tenantId } } });
      await prisma.dispatchAssignment.deleteMany({ where: { tenantId } });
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

  // ─── Section 1: Complete Happy Path (vendor, non-admin) ───

  it('full lifecycle: PENDING → ACCEPTED → PREPARING → READY → PICKED_UP → ON_THE_WAY → DELIVERED', async () => {
    const oid = await createOrder();

    const steps: Array<{ status: string; timestampField?: string }> = [
      { status: 'ACCEPTED', timestampField: 'acceptedAt' },
      { status: 'PREPARING' },
      { status: 'READY', timestampField: 'preparedAt' },
      { status: 'PICKED_UP', timestampField: 'pickedUpAt' },
      { status: 'ON_THE_WAY' },
      { status: 'DELIVERED', timestampField: 'deliveredAt' },
    ];

    for (const step of steps) {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/orders/${oid}/status`)
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${vendorToken}`)
        .send({ status: step.status })
        .expect(200);

      expect(res.body.data.status).toBe(step.status);

      if (step.timestampField) {
        expect(res.body.data[step.timestampField]).toBeTruthy();
      }
    }
  });

  // ─── Section 2: Invalid Transitions (vendor, should 400) ───

  it('PENDING → PREPARING (skip ACCEPTED) → 400', async () => {
    const oid = await createOrder();
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'PREPARING' })
      .expect(400);
  });

  it('PENDING → READY (skip multiple) → 400', async () => {
    const oid = await createOrder();
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'READY' })
      .expect(400);
  });

  it('PENDING → DELIVERED (skip all) → 400', async () => {
    const oid = await createOrder();
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'DELIVERED' })
      .expect(400);
  });

  it('ACCEPTED → READY (skip PREPARING) → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'ACCEPTED');

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'READY' })
      .expect(400);
  });

  it('ACCEPTED → DELIVERED (skip many) → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'ACCEPTED');

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'DELIVERED' })
      .expect(400);
  });

  it('PREPARING → PICKED_UP (skip READY) → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'PREPARING');

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'PICKED_UP' })
      .expect(400);
  });

  it('READY → ON_THE_WAY (skip PICKED_UP) → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'READY');

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'ON_THE_WAY' })
      .expect(400);
  });

  it('READY → DELIVERED (skip two) → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'READY');

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'DELIVERED' })
      .expect(400);
  });

  it('CANCELLED → ACCEPTED → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'CANCELLED');

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'ACCEPTED' })
      .expect(400);
  });

  it('CANCELLED → PENDING → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'CANCELLED');

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'PENDING' })
      .expect(400);
  });

  it('DELIVERED → ACCEPTED → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'DELIVERED');

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'ACCEPTED' })
      .expect(400);
  });

  it('DELIVERED → PENDING → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'DELIVERED');

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'PENDING' })
      .expect(400);
  });

  // ─── Section 3: Cancel Rules ───

  it('customer cancel PENDING → 200', async () => {
    const oid = await createOrder();

    const res = await request(app.getHttpServer())
      .post(`/api/v1/orders/${oid}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('CANCELLED');
    expect(res.body.data.cancelledAt).toBeTruthy();
  });

  it('customer cancel ACCEPTED → 200', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'ACCEPTED');

    const res = await request(app.getHttpServer())
      .post(`/api/v1/orders/${oid}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('CANCELLED');
  });

  it('customer cancel PREPARING → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'PREPARING');

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${oid}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(400);
  });

  it('customer cancel READY → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'READY');

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${oid}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(400);
  });

  it('customer cancel PICKED_UP → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'PICKED_UP');

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${oid}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(400);
  });

  it('customer cancel ON_THE_WAY → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'ON_THE_WAY');

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${oid}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(400);
  });

  it('customer cancel DELIVERED → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'DELIVERED');

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${oid}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(400);
  });

  it('customer cancel already CANCELLED → 400', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'CANCELLED');

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${oid}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(400);
  });

  // ─── Section 4: Admin Override ───

  it('admin can go PENDING → DELIVERED directly', async () => {
    const oid = await createOrder();

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DELIVERED' })
      .expect(200);

    expect(res.body.data.status).toBe('DELIVERED');
    expect(res.body.data.deliveredAt).toBeTruthy();
  });

  it('admin can go PREPARING → DELIVERED directly', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'PREPARING');

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DELIVERED' })
      .expect(200);

    expect(res.body.data.status).toBe('DELIVERED');
  });

  it('admin can cancel order in any state (ON_THE_WAY → CANCELLED)', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'ON_THE_WAY');

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CANCELLED', note: 'Admin override' })
      .expect(200);

    expect(res.body.data.status).toBe('CANCELLED');
    expect(res.body.data.cancelledAt).toBeTruthy();
  });

  it('admin can cancel DELIVERED order', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'DELIVERED');

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CANCELLED', note: 'Post-delivery cancel' })
      .expect(200);

    expect(res.body.data.status).toBe('CANCELLED');
  });

  // ─── Section 5: Status History ───

  it('status history records every transition through full lifecycle', async () => {
    const oid = await createOrder();

    const statuses = ['ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP', 'ON_THE_WAY', 'DELIVERED'];
    for (const status of statuses) {
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/${oid}/status`)
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status })
        .expect(200);
    }

    const res = await request(app.getHttpServer())
      .get(`/api/v1/orders/${oid}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const history = res.body.data.statusHistory;
    // 1 initial (null → PENDING) + 6 transitions = 7 entries
    expect(history).toHaveLength(7);

    expect(history[0]).toMatchObject({ fromStatus: null, toStatus: 'PENDING' });
    expect(history[1]).toMatchObject({ fromStatus: 'PENDING', toStatus: 'ACCEPTED' });
    expect(history[2]).toMatchObject({ fromStatus: 'ACCEPTED', toStatus: 'PREPARING' });
    expect(history[3]).toMatchObject({ fromStatus: 'PREPARING', toStatus: 'READY' });
    expect(history[4]).toMatchObject({ fromStatus: 'READY', toStatus: 'PICKED_UP' });
    expect(history[5]).toMatchObject({ fromStatus: 'PICKED_UP', toStatus: 'ON_THE_WAY' });
    expect(history[6]).toMatchObject({ fromStatus: 'ON_THE_WAY', toStatus: 'DELIVERED' });
  });

  it('DELIVERED → REFUNDED is a valid vendor transition', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'DELIVERED');

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'REFUNDED' })
      .expect(200);

    expect(res.body.data.status).toBe('REFUNDED');
  });

  it('REFUNDED is terminal — cannot transition further (vendor)', async () => {
    const oid = await createOrder();
    await advanceToStatus(oid, 'REFUNDED');

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${oid}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: 'DELIVERED' })
      .expect(400);
  });
});

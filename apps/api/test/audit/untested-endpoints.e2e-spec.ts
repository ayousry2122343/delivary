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

async function createPhoneUser(
  app: INestApplication,
  prisma: PrismaService,
  mockSms: MockSmsAdapter,
  slug: string,
  phoneSuffix: string,
  clientApp: string,
  role?: UserRole,
): Promise<{ token: string; userId: string }> {
  const phone = `+2012${phoneSuffix}`;

  const otp1 = await request(app.getHttpServer())
    .post('/api/v1/auth/phone/send-otp')
    .set('X-Tenant-Slug', slug)
    .set('X-Client-App', clientApp)
    .send({ phone, countryCode: 'EG' })
    .expect(202);

  const code1 = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);

  const verify1 = await request(app.getHttpServer())
    .post('/api/v1/auth/phone/verify-otp')
    .set('X-Tenant-Slug', slug)
    .set('X-Client-App', clientApp)
    .send({ challengeId: otp1.body.data.challengeId, code: code1 })
    .expect(200);

  const userId = verify1.body.data.user.id;

  if (role) {
    await prisma.user.update({ where: { id: userId }, data: { role } });

    // Re-auth to get a token that reflects the new role
    const otp2 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', clientApp)
      .send({ phone, countryCode: 'EG' })
      .expect(202);

    const code2 = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);

    const verify2 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', clientApp)
      .send({ challengeId: otp2.body.data.challengeId, code: code2 })
      .expect(200);

    return { token: verify2.body.data.accessToken, userId };
  }

  return { token: verify1.body.data.accessToken, userId };
}

/**
 * Audit: Untested Endpoints
 *
 * Tests for 10 API endpoints that had zero e2e test coverage:
 *  1. POST /dispatch/:id/cancel
 *  2. POST /notifications/admin/broadcast
 *  3. GET /orders/vendor
 *  4. DELETE /drivers/me/vehicles/:vehicleId
 *  5. GET /vendors/:vendorId/branches/:branchId
 *  6. PATCH /vendors/:vendorId/branches/:branchId
 *  7. DELETE /vendors/:vendorId/branches/:branchId
 *  8. POST /reviews/:id/reply
 *  9. GET /wallet/admin/user/:userId
 * 10. POST /auth/social/login
 */
describe('Audit — Untested Endpoints (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let customerId: string;
  let driverToken: string;
  let driverUserId: string;
  let driverProfileId: string;
  let vendorOwnerToken: string;
  let vendorOwnerUserId: string;
  let vendorId: string;
  let branchId: string;
  let productId: string;
  let orderId: string;
  let deliveredOrderId: string;
  let reviewId: string;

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

    // ── 1. Create tenant ──
    slug = `audit-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Audit Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // ── 2. Create CUSTOMER ──
    const ts = Date.now().toString().slice(-8);
    const customer = await createPhoneUser(app, prisma, mockSms, slug, ts, 'customer-mobile');
    customerToken = customer.token;
    customerId = customer.userId;

    // ── 3. Create VENDOR_OWNER user ──
    const vo = await createPhoneUser(
      app, prisma, mockSms, slug,
      `${Date.now().toString().slice(-7)}1`, 'admin-web',
      UserRole.VENDOR_OWNER,
    );
    vendorOwnerToken = vo.token;
    vendorOwnerUserId = vo.userId;

    // ── 4. Create vendor owned by VENDOR_OWNER ──
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Audit Vendor', nameAr: 'مطعم التدقيق' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    // Link vendor to owner
    await prisma.vendor.update({
      where: { id: vendorId },
      data: { ownerId: vendorOwnerUserId },
    });

    // ── 5. Create branch ──
    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Audit Branch',
        nameAr: 'فرع التدقيق',
        latitude: 30.0444,
        longitude: 31.2357,
      })
      .expect(201);
    branchId = branchRes.body.data.id;

    // ── 6. Create category + product ──
    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Audit Food', nameAr: 'طعام', vendorId })
      .expect(201);

    const prodRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Audit Burger',
        nameAr: 'برجر تدقيق',
        categoryId: catRes.body.data.id,
        vendorId,
        basePrice: 50,
      })
      .expect(201);
    productId = prodRes.body.data.id;

    // ── 7. Create DRIVER ──
    const driver = await createPhoneUser(
      app, prisma, mockSms, slug,
      `${Date.now().toString().slice(-7)}2`, 'driver-mobile',
      UserRole.DRIVER,
    );
    driverToken = driver.token;
    driverUserId = driver.userId;

    const profileRes = await request(app.getHttpServer())
      .post('/api/v1/drivers')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: driverUserId })
      .expect(201);
    driverProfileId = profileRes.body.data.id;

    await request(app.getHttpServer())
      .patch(`/api/v1/drivers/${driverProfileId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    await request(app.getHttpServer())
      .put('/api/v1/drivers/me/availability')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ availability: 'ONLINE' })
      .expect(200);

    await request(app.getHttpServer())
      .put('/api/v1/drivers/me/location')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ latitude: 30.05, longitude: 31.24 })
      .expect(200);

    // ── 8. Create order (PENDING) for dispatch tests ──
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

    // ── 9. Create a delivered order for reviews ──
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
    deliveredOrderId = order2Res.body.data.id;

    for (const status of ['ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP', 'ON_THE_WAY', 'DELIVERED']) {
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/${deliveredOrderId}/status`)
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status })
        .expect(200);
    }

    // ── 10. Create review on delivered order ──
    const revRes = await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: deliveredOrderId,
        vendorId,
        foodRating: 5,
        packagingRating: 4,
        deliveryRating: 5,
        comment: 'Great food!',
      })
      .expect(201);
    reviewId = revRes.body.data.id;

    // ── 11. Create wallet for customer ──
    await request(app.getHttpServer())
      .post('/api/v1/wallet')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ type: 'CUSTOMER' })
      .expect(201);
  }, 60_000);

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.notification.deleteMany({ where: { tenantId } });
      await prisma.review.deleteMany({ where: { tenantId } });
      await prisma.walletTransaction.deleteMany({ where: { wallet: { tenantId } } });
      await prisma.walletAccount.deleteMany({ where: { tenantId } });
      await prisma.dispatchAssignment.deleteMany({ where: { tenantId } });
      await prisma.orderStatusHistory.deleteMany({ where: { order: { tenantId } } });
      await prisma.orderItem.deleteMany({ where: { order: { tenantId } } });
      await prisma.order.deleteMany({ where: { tenantId } });
      await prisma.cartItem.deleteMany({ where: { cart: { tenantId } } });
      await prisma.cart.deleteMany({ where: { tenantId } });
      await prisma.driverShift.deleteMany({ where: { driver: { tenantId } } });
      await prisma.driverDocument.deleteMany({ where: { driver: { tenantId } } });
      await prisma.driverVehicle.deleteMany({ where: { driver: { tenantId } } });
      await prisma.driverProfile.deleteMany({ where: { tenantId } });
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

  // ──────────────────────────────────────────────────────────
  // 1. POST /dispatch/:id/cancel — cancel active dispatch
  // ──────────────────────────────────────────────────────────

  it('POST /dispatch/:id/cancel — cancel dispatch for order → 200', async () => {
    // Create a dispatch first
    const dispatchRes = await request(app.getHttpServer())
      .post('/api/v1/dispatch')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId })
      .expect(201);

    expect(dispatchRes.body.data.status).toBe('OFFERED');

    // Cancel it (the route uses orderId as the :id param)
    const res = await request(app.getHttpServer())
      .post(`/api/v1/dispatch/${orderId}/cancel`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data).toHaveProperty('cancelled');
    expect(res.body.data.cancelled).toBeGreaterThanOrEqual(1);
  });

  // ──────────────────────────────────────────────────────────
  // 2. POST /notifications/admin/broadcast — bulk notification
  // ──────────────────────────────────────────────────────────

  it('POST /notifications/admin/broadcast — broadcast to multiple users → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/notifications/admin/broadcast')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        userIds: [customerId, driverUserId],
        type: 'SYSTEM',
        titleEn: 'System Update',
        titleAr: 'تحديث النظام',
        bodyEn: 'Scheduled maintenance tonight.',
        bodyAr: 'صيانة مجدولة الليلة.',
      })
      .expect(201);

    expect(res.body.data).toHaveProperty('count');
    expect(res.body.data.count).toBe(2);
  });

  it('POST /notifications/admin/broadcast — empty userIds → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/notifications/admin/broadcast')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        userIds: [],
        type: 'SYSTEM',
        titleEn: 'X',
        titleAr: 'X',
        bodyEn: 'X',
        bodyAr: 'X',
      })
      .expect(400);
  });

  // ──────────────────────────────────────────────────────────
  // 3. GET /orders/vendor — vendor order list
  // ──────────────────────────────────────────────────────────

  it('GET /orders/vendor — vendor owner lists orders for their vendor → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/orders/vendor')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta).toHaveProperty('total');
    // The vendor owner owns the vendor, so should see at least our orders
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /orders/vendor — CUSTOMER cannot access → 403', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/orders/vendor')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  // ──────────────────────────────────────────────────────────
  // 4. DELETE /drivers/me/vehicles/:vehicleId
  // ──────────────────────────────────────────────────────────

  it('DELETE /drivers/me/vehicles/:vehicleId — driver removes own vehicle → 204', async () => {
    // Create a vehicle first
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/drivers/me/vehicles')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        type: 'MOTORCYCLE',
        plateNumber: 'DEL-1234',
        model: 'Honda CBR',
        year: 2023,
        color: 'Red',
      })
      .expect(201);

    const vehicleId = createRes.body.data.id;

    await request(app.getHttpServer())
      .delete(`/api/v1/drivers/me/vehicles/${vehicleId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(204);

    // Verify vehicle is gone (or soft-deleted)
    const vehicle = await prisma.driverVehicle.findUnique({ where: { id: vehicleId } });
    expect(vehicle === null || vehicle.deletedAt !== null).toBe(true);
  });

  // ──────────────────────────────────────────────────────────
  // 5. GET /vendors/:vendorId/branches/:branchId
  // ──────────────────────────────────────────────────────────

  it('GET /vendors/:vendorId/branches/:branchId — get single branch → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/vendors/${vendorId}/branches/${branchId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data).toMatchObject({
      id: branchId,
      vendorId,
      nameEn: 'Audit Branch',
    });
  });

  it('GET /vendors/:vendorId/branches/:branchId — non-existent → 404', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/vendors/${vendorId}/branches/nonexistent-id`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });

  // ──────────────────────────────────────────────────────────
  // 6. PATCH /vendors/:vendorId/branches/:branchId — update
  // ──────────────────────────────────────────────────────────

  it('PATCH /vendors/:vendorId/branches/:branchId — update branch name → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/vendors/${vendorId}/branches/${branchId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Updated Branch Name' })
      .expect(200);

    expect(res.body.data.nameEn).toBe('Updated Branch Name');
    expect(res.body.data.id).toBe(branchId);
  });

  // ──────────────────────────────────────────────────────────
  // 7. DELETE /vendors/:vendorId/branches/:branchId — soft delete
  // ──────────────────────────────────────────────────────────

  it('DELETE /vendors/:vendorId/branches/:branchId — soft-delete branch → 204', async () => {
    // Create a second branch specifically for deletion
    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Disposable Branch',
        nameAr: 'فرع مؤقت',
        latitude: 30.05,
        longitude: 31.25,
      })
      .expect(201);

    const delBranchId = branchRes.body.data.id;

    await request(app.getHttpServer())
      .delete(`/api/v1/vendors/${vendorId}/branches/${delBranchId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(204);

    // Verify soft-deleted
    const branch = await prisma.vendorBranch.findUnique({ where: { id: delBranchId } });
    expect(branch?.deletedAt).toBeTruthy();
  });

  // ──────────────────────────────────────────────────────────
  // 8. POST /reviews/:id/reply — vendor owner reply
  // ──────────────────────────────────────────────────────────

  it('POST /reviews/:id/reply — vendor owner replies to review → 200', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/reviews/${reviewId}/reply`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({ reply: 'Thank you for your kind feedback!' })
      .expect(200);

    expect(res.body.data.vendorReply).toBe('Thank you for your kind feedback!');
    expect(res.body.data.repliedAt).toBeTruthy();
  });

  it('POST /reviews/:id/reply — CUSTOMER cannot reply → 403', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/reviews/${reviewId}/reply`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reply: 'Impersonation attempt' })
      .expect(403);
  });

  // ──────────────────────────────────────────────────────────
  // 9. GET /wallet/admin/user/:userId — admin wallet lookup
  // ──────────────────────────────────────────────────────────

  it('GET /wallet/admin/user/:userId — admin gets customer wallets → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/wallet/admin/user/${customerId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0]).toHaveProperty('type');
    expect(res.body.data[0]).toHaveProperty('balance');
  });

  it('GET /wallet/admin/user/:userId — CUSTOMER cannot access → 403', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/wallet/admin/user/${customerId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  // ──────────────────────────────────────────────────────────
  // 10. POST /auth/social/login — stub returns 501
  // ──────────────────────────────────────────────────────────

  it('POST /auth/social/login — stub returns 501 (not configured) and does not 500', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/social/login')
      .set('X-Tenant-Slug', slug)
      .send({ provider: 'google', idToken: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.test' });

    // Should be 501 (Not Implemented) per the stub, not a 500 crash
    expect(res.status).toBe(501);
  });

  it('POST /auth/social/login — invalid provider → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/social/login')
      .set('X-Tenant-Slug', slug)
      .send({ provider: 'tiktok', idToken: 'abc' })
      .expect(400);
  });
});

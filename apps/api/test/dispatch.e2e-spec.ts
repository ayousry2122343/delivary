import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { UserRole } from '@prisma/client';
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

async function createDriverUser(
  app: INestApplication,
  prisma: PrismaService,
  mockSms: MockSmsAdapter,
  slug: string,
  phoneSuffix: string,
): Promise<{ token: string; userId: string }> {
  const phone = `+2012${phoneSuffix}`;

  const otp1 = await request(app.getHttpServer())
    .post('/api/v1/auth/phone/send-otp')
    .set('X-Tenant-Slug', slug)
    .set('X-Client-App', 'driver-mobile')
    .send({ phone, countryCode: 'EG' })
    .expect(202);

  const code1 = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);

  const verify1 = await request(app.getHttpServer())
    .post('/api/v1/auth/phone/verify-otp')
    .set('X-Tenant-Slug', slug)
    .set('X-Client-App', 'driver-mobile')
    .send({ challengeId: otp1.body.data.challengeId, code: code1 })
    .expect(200);

  const userId = verify1.body.data.user.id;

  await prisma.user.update({
    where: { id: userId },
    data: { role: UserRole.DRIVER },
  });

  const otp2 = await request(app.getHttpServer())
    .post('/api/v1/auth/phone/send-otp')
    .set('X-Tenant-Slug', slug)
    .set('X-Client-App', 'driver-mobile')
    .send({ phone, countryCode: 'EG' })
    .expect(202);

  const code2 = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);

  const verify2 = await request(app.getHttpServer())
    .post('/api/v1/auth/phone/verify-otp')
    .set('X-Tenant-Slug', slug)
    .set('X-Client-App', 'driver-mobile')
    .send({ challengeId: otp2.body.data.challengeId, code: code2 })
    .expect(200);

  return { token: verify2.body.data.accessToken, userId };
}

describe('Dispatch (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let driverToken: string;
  let driverUserId: string;
  let driverProfileId: string;
  let customerToken: string;
  let vendorId: string;
  let productId: string;
  let orderId: string;
  let assignmentId: string;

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
    slug = `disp-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Dispatch Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create vendor + branch + product
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Test Restaurant', nameAr: 'مطعم تجريبي' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Main Branch',
        nameAr: 'الفرع الرئيسي',
        latitude: 30.0444,
        longitude: 31.2357,
      })
      .expect(201);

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
        nameEn: 'Test Product',
        nameAr: 'منتج تجريبي',
        categoryId: catRes.body.data.id,
        vendorId,
        basePrice: 50,
      })
      .expect(201);
    productId = prodRes.body.data.id;

    // 3. Create customer + order
    const custPhone = `+2013${Date.now().toString().slice(-8)}`;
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

    // Add to cart + create order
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

    // 4. Create DRIVER user with profile (APPROVED, ONLINE, with location)
    const suffix = Date.now().toString().slice(-8);
    const driver = await createDriverUser(app, prisma, mockSms, slug, suffix);
    driverToken = driver.token;
    driverUserId = driver.userId;

    // Admin creates driver profile
    const profileRes = await request(app.getHttpServer())
      .post('/api/v1/drivers')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: driverUserId })
      .expect(201);
    driverProfileId = profileRes.body.data.id;

    // Admin approves driver
    await request(app.getHttpServer())
      .patch(`/api/v1/drivers/${driverProfileId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    // Driver goes online + sets location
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
      .send({ latitude: 30.0500, longitude: 31.2400 })
      .expect(200);
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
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

  // ─── Auto Dispatch ───

  it('POST /dispatch — auto-assign nearest driver → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/dispatch')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      orderId,
      driverId: driverProfileId,
      status: 'OFFERED',
      attempt: 1,
    });
    expect(res.body.data.distanceKm).toBeGreaterThanOrEqual(0);
    expect(res.body.data.offeredAt).toBeTruthy();
    expect(res.body.data.expiresAt).toBeTruthy();

    assignmentId = res.body.data.id;
  });

  it('GET /dispatch/order/:orderId — list dispatches for order → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/dispatch/order/${orderId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /dispatch/me — driver sees current assignment → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/dispatch/me')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(200);

    expect(res.body.data).toBeTruthy();
    expect(res.body.data.id).toBe(assignmentId);
    expect(res.body.data.status).toBe('OFFERED');
  });

  it('POST /dispatch/respond — driver accepts → 200', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/dispatch/respond')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ assignmentId, accept: true })
      .expect(200);

    expect(res.body.data.status).toBe('ACCEPTED');
    expect(res.body.data.respondedAt).toBeTruthy();
  });

  it('GET /dispatch — admin list all dispatches → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/dispatch')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  // ─── Manual Assign (new order) ───

  it('POST /dispatch/manual — admin manually assigns → 201', async () => {
    // Create another order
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

    const newOrderId = orderRes.body.data.id;

    const res = await request(app.getHttpServer())
      .post('/api/v1/dispatch/manual')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId: newOrderId, driverId: driverProfileId })
      .expect(201);

    expect(res.body.data).toMatchObject({
      orderId: newOrderId,
      driverId: driverProfileId,
      status: 'ACCEPTED',
      note: 'Manual assignment by admin',
    });
  });
});

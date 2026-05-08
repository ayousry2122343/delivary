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

describe('Pharmacy Admin (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let vendorOwnerToken: string;
  let pharmacyVendorId: string;
  let controlledProductId: string;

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
    slug = `pharm-adm-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Pharmacy Admin Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create pharmacy vendor
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Admin Test Pharmacy', nameAr: 'صيدلية أدمن', type: 'PHARMACY' })
      .expect(201);
    pharmacyVendorId = vendorRes.body.data.id;

    // 3. Create category + controlled product
    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Controlled', nameAr: 'مقيدة', vendorId: pharmacyVendorId })
      .expect(201);
    const categoryId = catRes.body.data.id;

    const ctrlRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Codeine Syrup', nameAr: 'شراب كوديين',
        categoryId, vendorId: pharmacyVendorId, basePrice: 60.00,
      })
      .expect(201);
    controlledProductId = ctrlRes.body.data.id;
    await prisma.product.update({
      where: { id: controlledProductId },
      data: { prescriptionRequired: true, controlledSubstanceSchedule: 'SCHEDULE_V' },
    });

    // 4. Customer + vendor owner setup
    const custPhone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: custPhone, countryCode: 'EG' })
      .expect(202);
    const custCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const custVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code: custCode })
      .expect(200);
    customerToken = custVerifyRes.body.data.accessToken;

    const ownerPhone = `+2011${Date.now().toString().slice(-8)}`;
    const ownerOtpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ phone: ownerPhone, countryCode: 'EG' })
      .expect(202);
    const ownerCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const ownerVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ challengeId: ownerOtpRes.body.data.challengeId, code: ownerCode })
      .expect(200);
    const ownerId = ownerVerifyRes.body.data.user.id;
    await prisma.user.update({ where: { id: ownerId }, data: { role: 'VENDOR_OWNER' } });
    await prisma.vendor.update({ where: { id: pharmacyVendorId }, data: { ownerId } });
    const reOtpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ phone: ownerPhone, countryCode: 'EG' })
      .expect(202);
    const reCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const reVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'admin-web')
      .send({ challengeId: reOtpRes.body.data.challengeId, code: reCode })
      .expect(200);
    vendorOwnerToken = reVerifyRes.body.data.accessToken;

    // 5. Create a prescription and an order with controlled substance
    const rxRes = await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Admin Report Test',
        images: [{ url: 'https://storage.example.com/rx/admin-test.jpg' }],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${rxRes.body.data.id}/verify`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    // Create order with controlled product
    const cartRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId: pharmacyVendorId, productId: controlledProductId, quantity: 1 })
      .expect(201);

    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ cartId: cartRes.body.data.id, prescriptionId: rxRes.body.data.id })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/orders/${orderRes.body.data.id}/approve-rx`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (tenant) {
      await prisma.orderPrescription.deleteMany({ where: { order: { tenantId } } });
      await prisma.prescriptionImage.deleteMany({ where: { prescription: { tenantId } } });
      await prisma.prescription.deleteMany({ where: { tenantId } });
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
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await app.close();
  });

  it('GET /pharmacy/admin/prescriptions — admin lists all prescriptions', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pharmacy/admin/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /pharmacy/admin/prescriptions — filter by status', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pharmacy/admin/prescriptions?status=VERIFIED')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    for (const rx of res.body.data) {
      expect(rx.status).toBe('VERIFIED');
    }
  });

  it('GET /pharmacy/admin/controlled-report — returns controlled substance orders', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pharmacy/admin/controlled-report')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    const order = res.body.data[0];
    expect(order.controlledItems.length).toBeGreaterThanOrEqual(1);
    expect(order.controlledItems[0].schedule).not.toBe('NONE');
  });

  it('GET /pharmacy/admin/controlled-report — date range filter', async () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    const tomorrow = new Date(Date.now() + 86400000).toISOString();

    const res = await request(app.getHttpServer())
      .get(`/api/v1/pharmacy/admin/controlled-report?startDate=${yesterday}&endDate=${tomorrow}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /pharmacy/admin/prescriptions — non-admin → 403', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/pharmacy/admin/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });
});

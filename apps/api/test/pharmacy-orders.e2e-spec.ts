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

describe('Pharmacy Orders (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let vendorOwnerToken: string;
  let pharmacyVendorId: string;
  let rxProductId: string;
  let normalProductId: string;
  let controlledProductId: string;
  let verifiedRxId: string;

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
    slug = `pharm-ord-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Pharmacy Orders Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create pharmacy vendor + category + products
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Test Pharmacy', nameAr: 'صيدلية تست', type: 'PHARMACY' })
      .expect(201);
    pharmacyVendorId = vendorRes.body.data.id;

    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Medications', nameAr: 'أدوية', vendorId: pharmacyVendorId })
      .expect(201);
    const categoryId = catRes.body.data.id;

    // Normal product (no Rx required)
    const normalRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Vitamin C', nameAr: 'فيتامين سي',
        categoryId, vendorId: pharmacyVendorId, basePrice: 25.00,
      })
      .expect(201);
    normalProductId = normalRes.body.data.id;

    // Rx-required product
    const rxRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Amoxicillin 500mg', nameAr: 'أموكسيسيلين',
        categoryId, vendorId: pharmacyVendorId, basePrice: 45.00,
      })
      .expect(201);
    rxProductId = rxRes.body.data.id;
    await prisma.product.update({
      where: { id: rxProductId },
      data: { prescriptionRequired: true },
    });

    // Controlled substance product
    const ctrlRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Tramadol 50mg', nameAr: 'ترامادول',
        categoryId, vendorId: pharmacyVendorId, basePrice: 80.00,
      })
      .expect(201);
    controlledProductId = ctrlRes.body.data.id;
    await prisma.product.update({
      where: { id: controlledProductId },
      data: {
        prescriptionRequired: true,
        controlledSubstanceSchedule: 'SCHEDULE_IV',
      },
    });

    // 3. Create CUSTOMER via OTP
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

    // 4. Create VENDOR_OWNER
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
    // Re-login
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

    // 5. Create and verify a prescription
    const rxCreateRes = await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Order Test Patient',
        images: [{ url: 'https://storage.example.com/rx/order-test.jpg' }],
      })
      .expect(201);
    verifiedRxId = rxCreateRes.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${verifiedRxId}/verify`)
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

  // Helper: add item to cart and create order
  async function addToCartAndOrder(productId: string, prescriptionId?: string) {
    const cartRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId: pharmacyVendorId, productId, quantity: 1 })
      .expect(201);

    const cartId = cartRes.body.data.id;

    return request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ cartId, ...(prescriptionId && { prescriptionId }) });
  }

  it('Create order with normal product → PENDING (no Rx needed)', async () => {
    const res = await addToCartAndOrder(normalProductId);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('PENDING');
  });

  it('Create order with Rx product without prescription → 400', async () => {
    const res = await addToCartAndOrder(rxProductId);
    expect(res.status).toBe(400);
  });

  it('Create order with Rx product + unverified prescription → 400', async () => {
    const unverifiedRx = await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Unverified Test',
        images: [{ url: 'https://storage.example.com/rx/unverified.jpg' }],
      })
      .expect(201);

    const res = await addToCartAndOrder(rxProductId, unverifiedRx.body.data.id);
    expect(res.status).toBe(400);
  });

  it('Create order with Rx product + verified prescription → PENDING_RX_VERIFICATION', async () => {
    const res = await addToCartAndOrder(rxProductId, verifiedRxId);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('PENDING_RX_VERIFICATION');
  });

  it('Pharmacist approves order Rx → ACCEPTED', async () => {
    const orderRes = await addToCartAndOrder(rxProductId, verifiedRxId);
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id;

    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/orders/${orderId}/approve-rx`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(approveRes.body.data.status).toBe('ACCEPTED');
  });

  it('Pharmacist rejects order Rx → CANCELLED', async () => {
    const orderRes = await addToCartAndOrder(rxProductId, verifiedRxId);
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id;

    const rejectRes = await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/orders/${orderId}/reject-rx`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({ reason: 'Prescription does not match ordered medication' })
      .expect(200);

    expect(rejectRes.body.data.status).toBe('CANCELLED');
  });

  it('Non-pharmacist cannot approve order Rx → 403', async () => {
    const orderRes = await addToCartAndOrder(rxProductId, verifiedRxId);
    expect(orderRes.status).toBe(201);

    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/orders/${orderRes.body.data.id}/approve-rx`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  it('Create order with controlled substance + verified prescription → audit log created', async () => {
    const orderRes = await addToCartAndOrder(controlledProductId, verifiedRxId);
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/orders/${orderId}/approve-rx`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    const auditLogs = await prisma.auditLog.findMany({
      where: { tenantId, entityType: 'Order', entityId: orderId },
    });
    expect(auditLogs.length).toBeGreaterThanOrEqual(1);
  });
});

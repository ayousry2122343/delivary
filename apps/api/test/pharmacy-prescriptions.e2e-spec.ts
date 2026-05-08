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

describe('Pharmacy Prescriptions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let vendorOwnerToken: string;
  let pharmacyVendorId: string;
  let prescriptionId: string;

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
    slug = `pharm-rx-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Pharmacy Test Tenant',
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
      .send({ nameEn: 'City Pharmacy', nameAr: 'صيدلية المدينة', type: 'PHARMACY' })
      .expect(201);

    pharmacyVendorId = vendorRes.body.data.id;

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

    // 4. Create VENDOR_OWNER via OTP + role update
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
    vendorOwnerToken = ownerVerifyRes.body.data.accessToken;

    // Promote to VENDOR_OWNER and assign vendor
    await prisma.user.update({
      where: { id: ownerId },
      data: { role: 'VENDOR_OWNER' },
    });
    await prisma.vendor.update({
      where: { id: pharmacyVendorId },
      data: { ownerId },
    });

    // Re-login to get token with updated role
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

  // ─── Upload ───

  it('POST /pharmacy/prescriptions — customer uploads prescription → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Ahmed Mohamed',
        doctorName: 'Dr. Youssef',
        notes: 'For blood pressure medication',
        images: [{ url: 'https://storage.example.com/rx/img1.jpg', sortOrder: 0 }],
      })
      .expect(201);

    expect(res.body.data.status).toBe('PENDING_VERIFICATION');
    expect(res.body.data.patientName).toBe('Ahmed Mohamed');
    expect(res.body.data.images).toHaveLength(1);
    prescriptionId = res.body.data.id;
  });

  it('POST /pharmacy/prescriptions — without images → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Ahmed Mohamed',
        images: [],
      })
      .expect(400);
  });

  it('POST /pharmacy/prescriptions — without patientName → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        images: [{ url: 'https://storage.example.com/rx/img1.jpg' }],
      })
      .expect(400);
  });

  it('POST /pharmacy/prescriptions — non-CUSTOMER → 403', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Test',
        images: [{ url: 'https://storage.example.com/rx/img.jpg' }],
      })
      .expect(403);
  });

  // ─── List ───

  it('GET /pharmacy/prescriptions — customer lists own prescriptions', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /pharmacy/prescriptions — pharmacist lists pending for vendor', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /pharmacy/prescriptions/:id — get details', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/pharmacy/prescriptions/${prescriptionId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(prescriptionId);
    expect(res.body.data.images).toHaveLength(1);
  });

  // ─── Verify ───

  it('POST /pharmacy/prescriptions/:id/verify — pharmacist verifies → VERIFIED', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${prescriptionId}/verify`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('VERIFIED');
    expect(res.body.data.verifiedAt).toBeTruthy();
    expect(res.body.data.verifiedBy).toBeTruthy();
  });

  it('POST /pharmacy/prescriptions/:id/verify — non-pharmacist → 403', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${prescriptionId}/verify`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  // ─── Reject + Resubmit ───

  it('Reject → Resubmit → Reject cycle (max 3)', async () => {
    // Create a new prescription for reject testing
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/pharmacy/prescriptions')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId: pharmacyVendorId,
        patientName: 'Test Patient',
        images: [{ url: 'https://storage.example.com/rx/reject-test.jpg' }],
      })
      .expect(201);
    const rxId = createRes.body.data.id;

    // Reject 1
    const rejectRes = await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${rxId}/reject`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({ reason: 'Image is blurry' })
      .expect(200);
    expect(rejectRes.body.data.status).toBe('REJECTED');
    expect(rejectRes.body.data.rejectionReason).toBe('Image is blurry');
    expect(rejectRes.body.data.rejectionCount).toBe(1);

    // Resubmit 1
    const resubRes = await request(app.getHttpServer())
      .patch(`/api/v1/pharmacy/prescriptions/${rxId}/resubmit`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        images: [{ url: 'https://storage.example.com/rx/better.jpg' }],
      })
      .expect(200);
    expect(resubRes.body.data.status).toBe('PENDING_VERIFICATION');
    expect(resubRes.body.data.rejectionReason).toBeNull();

    // Reject 2 + Resubmit 2
    await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${rxId}/reject`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({ reason: 'Still unreadable' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/pharmacy/prescriptions/${rxId}/resubmit`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        images: [{ url: 'https://storage.example.com/rx/third-try.jpg' }],
      })
      .expect(200);

    // Reject 3 — should reach max
    const reject3Res = await request(app.getHttpServer())
      .post(`/api/v1/pharmacy/prescriptions/${rxId}/reject`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .send({ reason: 'Wrong prescription' })
      .expect(200);
    expect(reject3Res.body.data.rejectionCount).toBe(3);

    // Resubmit after 3 rejections → 400
    await request(app.getHttpServer())
      .patch(`/api/v1/pharmacy/prescriptions/${rxId}/resubmit`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        images: [{ url: 'https://storage.example.com/rx/fourth.jpg' }],
      })
      .expect(400);
  });
});

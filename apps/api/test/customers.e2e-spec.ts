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

describe('Customers (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let customerToken: string;
  let customerId: string;
  let vendorId: string;
  let productId: string;
  let addressId: string;
  let favoriteId: string;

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

    // 1. Create tenant via SaaS signup
    slug = `cust-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Customer Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    const adminToken = signupRes.body.data.accessToken;

    // 2. Create a vendor + product (needed for favorites)
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Test Vendor', nameAr: 'مطعم تجريبي' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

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
        basePrice: 49.99,
      })
      .expect(201);
    productId = prodRes.body.data.id;

    // 3. Create CUSTOMER via phone OTP flow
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
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.customerFavorite.deleteMany({ where: { tenantId } });
      await prisma.customerAddress.deleteMany({ where: { tenantId } });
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

  // ─── Addresses ───

  it('POST /customers/me/addresses — create address → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/customers/me/addresses')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        label: 'Home',
        addressEn: '12 Tahrir St, Cairo',
        addressAr: '12 شارع التحرير',
        latitude: 30.0444,
        longitude: 31.2357,
        isDefault: true,
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      tenantId,
      userId: customerId,
      label: 'Home',
      latitude: 30.0444,
      longitude: 31.2357,
      isDefault: true,
    });

    addressId = res.body.data.id;
  });

  it('GET /customers/me/addresses — list addresses → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/customers/me/addresses')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('PATCH /customers/me/addresses/:id — update address → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/customers/me/addresses/${addressId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ label: 'Work', addressEn: '5 Nasr City, Cairo' })
      .expect(200);

    expect(res.body.data.id).toBe(addressId);
    expect(res.body.data.label).toBe('Work');
    expect(res.body.data.addressEn).toBe('5 Nasr City, Cairo');
  });

  it('DELETE /customers/me/addresses/:id — soft delete → 204', async () => {
    // Create a throwaway address
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/customers/me/addresses')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ latitude: 30.1, longitude: 31.3 })
      .expect(201);

    const tempId = createRes.body.data.id;

    await request(app.getHttpServer())
      .delete(`/api/v1/customers/me/addresses/${tempId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(204);

    // Verify soft-deleted — should not appear in list
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/customers/me/addresses')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const ids = (listRes.body.data as Array<{ id: string }>).map((a) => a.id);
    expect(ids).not.toContain(tempId);
  });

  // ─── Favorites ───

  it('POST /customers/me/favorites — add vendor favorite → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/customers/me/favorites')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      tenantId,
      userId: customerId,
      vendorId,
      productId: null,
    });

    favoriteId = res.body.data.id;
  });

  it('POST /customers/me/favorites — duplicate vendor → 409', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/customers/me/favorites')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId })
      .expect(409);
  });

  it('GET /customers/me/favorites — list favorites → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/customers/me/favorites')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('DELETE /customers/me/favorites/:id — remove → 204', async () => {
    await request(app.getHttpServer())
      .delete(`/api/v1/customers/me/favorites/${favoriteId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(204);

    // Verify removed
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/customers/me/favorites')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const ids = (listRes.body.data as Array<{ id: string }>).map((f) => f.id);
    expect(ids).not.toContain(favoriteId);
  });
});

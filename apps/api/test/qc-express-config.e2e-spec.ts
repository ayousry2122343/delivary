import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { DeliveryZonesService } from '../src/modules/geography/services/delivery-zones.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) throw new Error(`Could not extract OTP code from: ${body}`);
  return match[1];
}

describe('QuickCommerce Express Config (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let zones: DeliveryZonesService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let cityId: string;
  let zoneId: string;
  let vendorId: string;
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
    zones = app.get(DeliveryZonesService);

    // 1. Tenant via SaaS signup
    slug = `qc-cfg-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'QC Config Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Country + city + zone via Prisma/service (no HTTP POST endpoints for these)
    const eg = await prisma.country.findUniqueOrThrow({ where: { code: 'EG' } });
    const city = await prisma.city.create({
      data: {
        countryId: eg.id,
        code: `QC-CFG-${Date.now()}`,
        nameEn: 'QC Config Cairo',
        nameAr: 'القاهرة',
        centerLat: 30.0444,
        centerLng: 31.2357,
      },
    });
    cityId = city.id;

    const zone = await zones.create({
      cityId,
      code: `QC-CFG-C-${Date.now()}`,
      nameEn: 'QC Cairo Central',
      nameAr: 'وسط القاهرة',
      baseDeliveryFee: 15,
      minOrderValue: 50,
      polygon: {
        type: 'Polygon',
        coordinates: [[[31.20, 30.00], [31.30, 30.00], [31.30, 30.10], [31.20, 30.10], [31.20, 30.00]]],
      },
    });
    zoneId = zone.id;

    // 3. Vendor + branch
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Express Grocery', nameAr: 'بقالة اكسبرس', type: 'GROCERY' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Main Store', nameAr: 'المتجر الرئيسي',
        latitude: 30.0444, longitude: 31.2357,
        deliveryZoneId: zoneId,
      })
      .expect(201);
    branchId = branchRes.body.data.id;

    // 4. Customer via OTP
    const custPhone = `+2019${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: custPhone, countryCode: 'EG' })
      .expect(202);

    const custCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code: custCode })
      .expect(200);
    customerToken = verifyRes.body.data.accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('PATCH /zones/:zoneId — enable express on zone', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/quick-commerce/express/zones/${zoneId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isExpressEnabled: true, expressMaxRadiusKm: 5, expressFeeOverride: 10 })
      .expect(200);

    expect(res.body.data.isExpressEnabled).toBe(true);
    expect(res.body.data.expressMaxRadiusKm).toBe(5);
    expect(res.body.data.expressFeeOverride).toBe(10);
  });

  it('GET /zones?cityId= — list express zones', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/express/zones?cityId=${cityId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].isExpressEnabled).toBe(true);
  });

  it('PATCH /branches/:branchId — configure branch express', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/quick-commerce/express/branches/${branchId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isExpressEnabled: true, expressDeliveryMins: 25, expressSurcharge: 8 })
      .expect(200);

    expect(res.body.data.isExpressEnabled).toBe(true);
    expect(res.body.data.expressDeliveryMins).toBe(25);
    expect(res.body.data.expressSurcharge).toBe(8);
  });

  it('PATCH /branches/:branchId — reject when zone not express-enabled', async () => {
    // Create a second zone without express
    const zone2 = await zones.create({
      cityId,
      code: `QC-CFG-N-${Date.now()}`,
      nameEn: 'QC Cairo North',
      nameAr: 'شمال القاهرة',
      baseDeliveryFee: 20,
      polygon: {
        type: 'Polygon',
        coordinates: [[[31.20, 30.10], [31.30, 30.10], [31.30, 30.20], [31.20, 30.20], [31.20, 30.10]]],
      },
    });

    // Create branch in non-express zone
    const branch2Res = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'North Store', nameAr: 'متجر الشمال', latitude: 30.15, longitude: 31.25, deliveryZoneId: zone2.id })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/quick-commerce/express/branches/${branch2Res.body.data.id}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isExpressEnabled: true })
      .expect(400);
  });

  it('GET /check-eligibility — eligible customer', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/express/check-eligibility?branchId=${branchId}&lat=30.05&lng=31.24`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.eligible).toBe(true);
    expect(res.body.data.surcharge).toBeDefined();
    expect(res.body.data.estimatedMins).toBeDefined();
  });

  it('GET /check-eligibility — customer outside zone', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/express/check-eligibility?branchId=${branchId}&lat=31.00&lng=32.00`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.eligible).toBe(false);
    expect(res.body.data.reason).toBeDefined();
  });
});

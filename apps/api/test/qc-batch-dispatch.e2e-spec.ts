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
import { BatchDispatchService } from '../src/modules/quick-commerce/services/batch-dispatch.service';

process.env.THROTTLER_DISABLED = '1';

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) throw new Error(`Could not extract OTP code from: ${body}`);
  return match[1];
}

describe('QuickCommerce Batch Dispatch (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let zones: DeliveryZonesService;
  let mockSms: MockSmsAdapter;
  let batchService: BatchDispatchService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let driverUserId: string;
  let driverProfileId: string;
  let zoneId: string;
  let vendorId: string;
  let branchId: string;
  let batchId: string;
  let orderId1: string;
  let orderId2: string;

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
    batchService = app.get(BatchDispatchService);

    // 1. Tenant via SaaS signup
    slug = `qc-batch-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'QC Batch Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Country + city + zone via Prisma/service
    const eg = await prisma.country.findUniqueOrThrow({ where: { code: 'EG' } });
    const city = await prisma.city.create({
      data: {
        countryId: eg.id,
        code: `QC-BATCH-${Date.now()}`,
        nameEn: 'QC Batch Cairo',
        nameAr: 'القاهرة',
        centerLat: 30.0444,
        centerLng: 31.2357,
      },
    });

    const zone = await zones.create({
      cityId: city.id,
      code: `QC-BATCH-C-${Date.now()}`,
      nameEn: 'QC Batch Cairo Central',
      nameAr: 'وسط القاهرة',
      baseDeliveryFee: 15,
      minOrderValue: 50,
      polygon: {
        type: 'Polygon',
        coordinates: [[[31.20, 30.00], [31.30, 30.00], [31.30, 30.10], [31.20, 30.10], [31.20, 30.00]]],
      },
    });
    zoneId = zone.id;

    // Enable express on zone
    await request(app.getHttpServer())
      .patch(`/api/v1/quick-commerce/express/zones/${zoneId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isExpressEnabled: true, expressMaxRadiusKm: 10 })
      .expect(200);

    // 3. Vendor + Branch
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Batch Grocery', nameAr: 'بقالة باتش', type: 'GROCERY' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Main', nameAr: 'الرئيسي',
        latitude: 30.0444, longitude: 31.2357,
        deliveryZoneId: zoneId,
      })
      .expect(201);
    branchId = branchRes.body.data.id;

    // Enable express on branch
    await request(app.getHttpServer())
      .patch(`/api/v1/quick-commerce/express/branches/${branchId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isExpressEnabled: true, expressDeliveryMins: 25, expressSurcharge: 8 })
      .expect(200);

    // 4. Create driver via OTP
    const driverPhone = `+2018${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'driver-mobile')
      .send({ phone: driverPhone, countryCode: 'EG' })
      .expect(202);

    const driverCode = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const driverVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'driver-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code: driverCode })
      .expect(200);
    driverUserId = driverVerifyRes.body.data.user.id;

    // Create driver profile (APPROVED, ONLINE, with location in zone)
    const dp = await prisma.driverProfile.create({
      data: {
        tenantId,
        userId: driverUserId,
        status: 'APPROVED',
        availability: 'ONLINE',
        currentLat: 30.05,
        currentLng: 31.24,
        zoneId,
      },
    });
    driverProfileId = dp.id;

    // 5. Create 2 orders directly in DB for batch testing
    orderId1 = (await prisma.order.create({
      data: {
        tenantId, orderNumber: `ORD-BATCH-1-${Date.now()}`,
        userId: driverUserId, vendorId, branchId,
        status: 'ACCEPTED', subtotal: 100, deliveryFee: 15, tax: 14, total: 129,
        isExpress: true, expressSurcharge: 8,
      },
    })).id;

    orderId2 = (await prisma.order.create({
      data: {
        tenantId, orderNumber: `ORD-BATCH-2-${Date.now()}`,
        userId: driverUserId, vendorId, branchId,
        status: 'ACCEPTED', subtotal: 80, deliveryFee: 15, tax: 11.2, total: 106.2,
        isExpress: true, expressSurcharge: 8,
      },
    })).id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('creates batch for first express order', async () => {
    const batch = await batchService.findOrCreateBatch(orderId1, zoneId, tenantId);

    expect(batch).toBeDefined();
    expect(batch.status).toBe('PENDING');
    expect(batch.zoneId).toBe(zoneId);
    batchId = batch.id;
  });

  it('second order joins existing batch', async () => {
    const batch = await batchService.findOrCreateBatch(orderId2, zoneId, tenantId);

    expect(batch.id).toBe(batchId);
  });

  it('assign batch to nearest driver', async () => {
    await batchService.assignBatch(batchId, tenantId);

    const batch = await prisma.riderBatch.findUnique({ where: { id: batchId } });
    expect(batch?.status).toBe('ASSIGNED');
  });

  it('driver accepts batch — all orders get driver', async () => {
    await batchService.driverRespondBatch(driverUserId, batchId, true, tenantId);

    const batch = await prisma.riderBatch.findUnique({ where: { id: batchId } });
    expect(batch?.status).toBe('IN_PROGRESS');
    expect(batch?.driverId).toBe(driverProfileId);

    const order1 = await prisma.order.findUnique({ where: { id: orderId1 } });
    expect(order1?.driverId).toBe(driverUserId);
  });

  it('GET /batches/:batchId — batch details', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/batches/${batchId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(batchId);
    expect(res.body.data.status).toBe('IN_PROGRESS');
    expect(res.body.data.orders).toBeDefined();
  });

  it('complete individual order in batch', async () => {
    const result = await batchService.completeBatchOrder(batchId, orderId1, tenantId);

    expect(result.batchCompleted).toBe(false);
    const order = await prisma.order.findUnique({ where: { id: orderId1 } });
    expect(order?.status).toBe('DELIVERED');
  });

  it('complete last order completes batch', async () => {
    const result = await batchService.completeBatchOrder(batchId, orderId2, tenantId);

    expect(result.batchCompleted).toBe(true);
    const batch = await prisma.riderBatch.findUnique({ where: { id: batchId } });
    expect(batch?.status).toBe('COMPLETED');
  });
});

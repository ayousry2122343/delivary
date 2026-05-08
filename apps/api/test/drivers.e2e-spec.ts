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

describe('Drivers (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let driverToken: string;
  let driverUserId: string;
  let driverProfileId: string;
  let vehicleId: string;
  let documentId: string;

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
    slug = `drv-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Drivers Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create a user via OTP, then promote to DRIVER
    const phone = `+2012${Date.now().toString().slice(-8)}`;

    const otpRes1 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'driver-mobile')
      .send({ phone, countryCode: 'EG' })
      .expect(202);

    const code1 = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);

    const verifyRes1 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'driver-mobile')
      .send({ challengeId: otpRes1.body.data.challengeId, code: code1 })
      .expect(200);

    driverUserId = verifyRes1.body.data.user.id;

    // Promote to DRIVER role
    await prisma.user.update({
      where: { id: driverUserId },
      data: { role: UserRole.DRIVER },
    });

    // Re-authenticate to get token with DRIVER role
    const otpRes2 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'driver-mobile')
      .send({ phone, countryCode: 'EG' })
      .expect(202);

    const code2 = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);

    const verifyRes2 = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'driver-mobile')
      .send({ challengeId: otpRes2.body.data.challengeId, code: code2 })
      .expect(200);

    driverToken = verifyRes2.body.data.accessToken;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.dispatchAssignment.deleteMany({ where: { tenantId } });
      await prisma.driverShift.deleteMany({ where: { driver: { tenantId } } });
      await prisma.driverDocument.deleteMany({ where: { driver: { tenantId } } });
      await prisma.driverVehicle.deleteMany({ where: { driver: { tenantId } } });
      await prisma.driverProfile.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  // ─── Admin: Create Driver Profile ───

  it('POST /drivers — admin creates driver profile → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/drivers')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: driverUserId })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      tenantId,
      userId: driverUserId,
      status: 'PENDING_ONBOARDING',
      availability: 'OFFLINE',
    });

    driverProfileId = res.body.data.id;
  });

  it('GET /drivers — admin list drivers → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/drivers')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('GET /drivers/:id — admin get driver detail → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/drivers/${driverProfileId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(driverProfileId);
    expect(res.body.data.userId).toBe(driverUserId);
  });

  // ─── Driver: Self-service ───

  it('GET /drivers/me/profile — driver gets own profile → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/drivers/me/profile')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(200);

    expect(res.body.data.userId).toBe(driverUserId);
    expect(res.body.data.status).toBe('PENDING_ONBOARDING');
  });

  it('PUT /drivers/me/location — update GPS → 200', async () => {
    const res = await request(app.getHttpServer())
      .put('/api/v1/drivers/me/location')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ latitude: 30.0444, longitude: 31.2357 })
      .expect(200);

    expect(res.body.data.currentLat).toBe(30.0444);
    expect(res.body.data.currentLng).toBe(31.2357);
    expect(res.body.data.lastLocationAt).toBeTruthy();
  });

  it('PUT /drivers/me/availability — non-approved cannot go ONLINE → 400', async () => {
    await request(app.getHttpServer())
      .put('/api/v1/drivers/me/availability')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ availability: 'ONLINE' })
      .expect(400);
  });

  // ─── Vehicles ───

  it('POST /drivers/me/vehicles — add vehicle → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/drivers/me/vehicles')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        type: 'MOTORCYCLE',
        plateNumber: 'ABC-1234',
        brand: 'Honda',
        model: 'PCX',
        color: 'Red',
        year: 2023,
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      type: 'MOTORCYCLE',
      plateNumber: 'ABC-1234',
      isActive: true,
    });

    vehicleId = res.body.data.id;
  });

  it('PATCH /drivers/me/vehicles/:id — update vehicle → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/drivers/me/vehicles/${vehicleId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ color: 'Blue' })
      .expect(200);

    expect(res.body.data.color).toBe('Blue');
  });

  // ─── Documents ───

  it('POST /drivers/me/documents — upload document → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/drivers/me/documents')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        type: 'NATIONAL_ID',
        fileUrl: 'https://storage.example.com/national-id.jpg',
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      type: 'NATIONAL_ID',
      status: 'PENDING',
    });

    documentId = res.body.data.id;
  });

  it('POST /drivers/:id/documents/:docId/review — admin approves → 200', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/drivers/${driverProfileId}/documents/${documentId}/review`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED', reviewNote: 'Looks good' })
      .expect(200);

    expect(res.body.data.status).toBe('APPROVED');
  });

  // ─── Admin approve driver + availability toggle ───

  it('PATCH /drivers/:id — admin approves driver → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/drivers/${driverProfileId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    expect(res.body.data.status).toBe('APPROVED');
    expect(res.body.data.onboardedAt).toBeTruthy();
  });

  it('PUT /drivers/me/availability — approved driver goes ONLINE → 200', async () => {
    const res = await request(app.getHttpServer())
      .put('/api/v1/drivers/me/availability')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ availability: 'ONLINE' })
      .expect(200);

    expect(res.body.data.availability).toBe('ONLINE');
  });

  // ─── Shifts ───

  it('POST /drivers/me/shifts/start — start shift → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/drivers/me/shifts/start')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({})
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      driverId: driverProfileId,
      endedAt: null,
    });
  });

  it('POST /drivers/me/shifts/end — end shift → 200', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/drivers/me/shifts/end')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(200);

    expect(res.body.data.endedAt).toBeTruthy();
  });

  it('GET /drivers/me/shifts — shift history → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/drivers/me/shifts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });
});

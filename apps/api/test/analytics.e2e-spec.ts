import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { UserRole } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { JwtTokenService } from '../src/modules/auth/services/jwt-token.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Analytics (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let vendorOwnerToken: string;
  let driverToken: string;
  let customerToken: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(new MockSmsAdapter())
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);
    const jwtService = app.get(JwtTokenService);

    // 1. Create tenant + admin via SaaS signup
    slug = `analytics-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Analytics Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create vendor owner user + vendor
    const vendorOwnerUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.VENDOR_OWNER,
        email: `vo+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Vendor Owner',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    await prisma.vendor.create({
      data: {
        tenantId,
        nameEn: 'Test Vendor',
        nameAr: 'مطعم تجريبي',
        slug: `v-${slug}`,
        ownerId: vendorOwnerUser.id,
      },
    });
    vendorOwnerToken = await jwtService.signAccessToken({
      sub: vendorOwnerUser.id,
      tenantId,
      role: UserRole.VENDOR_OWNER,
      clientApp: 'admin-web',
    });

    // 3. Create driver user + profile
    const driverUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.DRIVER,
        email: `driver+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Test Driver',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    await prisma.driverProfile.create({
      data: {
        tenantId,
        userId: driverUser.id,
        status: 'APPROVED',
      },
    });
    driverToken = await jwtService.signAccessToken({
      sub: driverUser.id,
      tenantId,
      role: UserRole.DRIVER,
      clientApp: 'driver-mobile',
    });

    // 4. Create customer user
    const customerUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        email: `cust+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Test Customer',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    customerToken = await jwtService.signAccessToken({
      sub: customerUser.id,
      tenantId,
      role: UserRole.CUSTOMER,
      clientApp: 'customer-mobile',
    });
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.dailyAnalyticsSnapshot.deleteMany({ where: { tenantId } });
      await prisma.driverDailyStats.deleteMany({ where: { tenantId } });
      await prisma.driverProfile.deleteMany({ where: { tenantId } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  // ── Dashboard (TENANT_ADMIN) ──

  it('GET /analytics/dashboard — 200, zero-filled KPIs for fresh tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.orderCount).toBe(0);
    expect(res.body.data.revenue).toBe(0);
    expect(res.body.data.avgDeliveryMinutes).toBeNull();
    expect(res.body.data.avgRating).toBeNull();
    expect(res.body.data.activeDrivers).toBe(0);
    expect(res.body.data.activeCustomers).toBe(0);
    expect(res.body.data.topProducts).toEqual([]);
  });

  // ── Vendor Dashboard ──

  it('GET /analytics/dashboard/vendor — 200, vendor-scoped for VENDOR_OWNER', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard/vendor')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(res.body.data.orderCount).toBe(0);
    expect(res.body.data.revenue).toBe(0);
  });

  // ── Driver Dashboard ──

  it('GET /analytics/dashboard/driver — 200, driver-scoped for DRIVER', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard/driver')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(200);

    expect(res.body.data.deliveryCount).toBe(0);
    expect(res.body.data.totalEarnings).toBe(0);
  });

  // ── Time Series ──

  it('GET /analytics/reports/time-series — 200, empty array for fresh tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/reports/time-series')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data).toEqual([]);
  });

  // ── Top Vendors ──

  it('GET /analytics/reports/top-vendors?limit=5 — 200, empty for fresh tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/reports/top-vendors?limit=5')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  // ── Top Products (VENDOR_OWNER) ──

  it('GET /analytics/reports/top-products — 200, as VENDOR_OWNER scoped to vendor', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/analytics/reports/top-products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(res.body.data).toEqual([]);
  });

  // ── Auth: 403 for CUSTOMER ──

  it('GET /analytics/dashboard — 403 for CUSTOMER', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  // ── Auth: 403 for VENDOR_OWNER on tenant-wide dashboard ──

  it('GET /analytics/dashboard — 403 for VENDOR_OWNER', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(403);
  });

  // ── Auth: 403 for DRIVER on top-vendors ──

  it('GET /analytics/reports/top-vendors — 403 for DRIVER', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/reports/top-vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(403);
  });

  // ── Auth: 401 without token ──

  it('GET /analytics/dashboard — 401 without auth', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard')
      .set('X-Tenant-Slug', slug)
      .expect(401);
  });

  // ── Validation: from > to ──

  it('GET /analytics/dashboard?from=2026-05-10&to=2026-05-01 — 400', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard?from=2026-05-10&to=2026-05-01')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  // ── Validation: range > 365 days ──

  it('GET /analytics/dashboard — 400 for range > 365 days', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/analytics/dashboard?from=2024-01-01&to=2026-05-01')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });
});

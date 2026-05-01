import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { UserRole, UserStatus } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { JwtTokenService } from '../src/modules/auth/services/jwt-token.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

const TEST_PREFIX = 'AZE-';

function squarePolygon(cx: number, cy: number, d = 0.05) {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [cx - d, cy - d],
        [cx + d, cy - d],
        [cx + d, cy + d],
        [cx - d, cy + d],
        [cx - d, cy - d],
      ],
    ],
  };
}

describe('Admin Zones (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtTokenService;
  let superAdminToken: string;
  let tenantAdminToken: string;
  const createdSuperAdminIds: string[] = [];
  const createdTenantAdminIds: string[] = [];
  const createdTenantIds: string[] = [];
  let testCityId: string;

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
    jwt = app.get(JwtTokenService);

    // Super-admin
    const superAdmin = await prisma.user.create({
      data: {
        role: UserRole.PLATFORM_SUPER_ADMIN,
        email: `${TEST_PREFIX}superadmin+${Date.now()}@platform.test`,
        passwordHash: '$2a$12$dummyhashforplatformsuper',
        status: UserStatus.ACTIVE,
        locale: 'en',
      },
    });
    createdSuperAdminIds.push(superAdmin.id);
    superAdminToken = await jwt.signAccessToken({
      sub: superAdmin.id,
      tenantId: null,
      role: UserRole.PLATFORM_SUPER_ADMIN,
      clientApp: 'admin-web',
    });

    // Tenant admin (for forbidden test)
    const tenant = await prisma.tenant.create({
      data: {
        slug: `${TEST_PREFIX.toLowerCase()}t-${Date.now()}`,
        name: 'AdmZones Test Tenant',
      },
    });
    createdTenantIds.push(tenant.id);
    const tenantAdmin = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        role: UserRole.TENANT_ADMIN,
        email: `${TEST_PREFIX}tadm+${Date.now()}@test.io`,
        passwordHash: '$2a$12$dummyhashfortenantadmin',
        status: UserStatus.ACTIVE,
        locale: 'en',
      },
    });
    createdTenantAdminIds.push(tenantAdmin.id);
    tenantAdminToken = await jwt.signAccessToken({
      sub: tenantAdmin.id,
      tenantId: tenant.id,
      role: UserRole.TENANT_ADMIN,
      clientApp: 'admin-web',
    });

    // City for tests
    const eg = await prisma.country.findUniqueOrThrow({ where: { code: 'EG' } });
    const city = await prisma.city.create({
      data: {
        countryId: eg.id,
        code: `${TEST_PREFIX}CAI`,
        nameEn: 'AdminZones Cairo',
        nameAr: 'القاهرة',
        centerLat: 30.0444,
        centerLng: 31.2357,
      },
    });
    testCityId = city.id;
  });

  afterAll(async () => {
    await prisma.deliveryZone.deleteMany({ where: { cityId: testCityId } });
    await prisma.city.delete({ where: { id: testCityId } }).catch(() => undefined);
    await prisma.user.deleteMany({
      where: { id: { in: [...createdSuperAdminIds, ...createdTenantAdminIds] } },
    });
    await prisma.tenant.deleteMany({ where: { id: { in: createdTenantIds } } });
    await app.close();
  });

  it('POST /admin/zones with valid polygon → 201, zone returned', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/zones')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        cityId: testCityId,
        code: 'AZE-Z1',
        nameEn: 'Zone1',
        nameAr: 'منطقة',
        baseDeliveryFee: 25,
        polygon: squarePolygon(31.2357, 30.0444),
      });
    expect(res.status).toBe(201);
    const zone = res.body.data;
    expect(zone.code).toBe('AZE-Z1');
    expect(zone.cityCode).toBe(`${TEST_PREFIX}CAI`);
    expect(zone.countryCode).toBe('EG');
    expect(zone.polygon.type).toBe('Polygon');
  });

  it('POST /admin/zones with malformed polygon (3 pts, not closed) → 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/zones')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        cityId: testCityId,
        code: 'AZE-Z-BAD1',
        nameEn: 'Bad',
        nameAr: 'ر',
        baseDeliveryFee: 10,
        polygon: {
          type: 'Polygon',
          coordinates: [
            [
              [0, 0],
              [1, 0],
              [1, 1],
            ],
          ],
        },
      });
    expect(res.status).toBe(400);
  });

  it('POST /admin/zones with invalid lat (>90) → 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/zones')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        cityId: testCityId,
        code: 'AZE-Z-BAD2',
        nameEn: 'Bad',
        nameAr: 'ر',
        baseDeliveryFee: 10,
        polygon: {
          type: 'Polygon',
          coordinates: [
            [
              [0, 91],
              [1, 91],
              [1, 92],
              [0, 91],
            ],
          ],
        },
      });
    expect(res.status).toBe(400);
  });

  it('POST /admin/zones as TENANT_ADMIN role → 403', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/zones')
      .set('Authorization', `Bearer ${tenantAdminToken}`)
      .send({
        cityId: testCityId,
        code: 'AZE-Z-FORBID',
        nameEn: 'X',
        nameAr: 'X',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31, 30),
      });
    expect(res.status).toBe(403);
  });

  it('POST /admin/zones without auth → 401', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/zones')
      .send({
        cityId: testCityId,
        code: 'AZE-Z-NOAUTH',
        nameEn: 'X',
        nameAr: 'X',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31, 30),
      });
    expect(res.status).toBe(401);
  });

  it('PUT /admin/zones/:id updates fields', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/admin/zones')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        cityId: testCityId,
        code: 'AZE-Z-UPD',
        nameEn: 'Old',
        nameAr: 'قديم',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.0, 30.0),
      });
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    const res = await request(app.getHttpServer())
      .put(`/api/v1/admin/zones/${id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ nameEn: 'New', baseDeliveryFee: 99 });
    expect(res.status).toBe(200);
    expect(res.body.data.nameEn).toBe('New');
    expect(res.body.data.baseDeliveryFee).toBe(99);
  });

  it('PUT /admin/zones/:id updates the polygon', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/admin/zones')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        cityId: testCityId,
        code: 'AZE-Z-UPD-POLY',
        nameEn: 'P',
        nameAr: 'پ',
        baseDeliveryFee: 5,
        polygon: squarePolygon(31.0, 30.0),
      });
    const id = created.body.data.id;
    const res = await request(app.getHttpServer())
      .put(`/api/v1/admin/zones/${id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ polygon: squarePolygon(50, 25) });
    expect(res.status).toBe(200);
    const ring = res.body.data.polygon.coordinates[0];
    expect(ring[0][0]).toBeCloseTo(50 - 0.05);
    expect(ring[0][1]).toBeCloseTo(25 - 0.05);
  });

  it('DELETE /admin/zones/:id → 204', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/admin/zones')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        cityId: testCityId,
        code: 'AZE-Z-DEL',
        nameEn: 'Z',
        nameAr: 'ز',
        baseDeliveryFee: 5,
        polygon: squarePolygon(31, 30),
      });
    const id = created.body.data.id;
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/admin/zones/${id}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(res.status).toBe(204);
  });

  it('GET /admin/zones/cities/:cityId returns array of zones', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/admin/zones')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        cityId: testCityId,
        code: 'AZE-Z-LIST',
        nameEn: 'L',
        nameAr: 'ل',
        baseDeliveryFee: 5,
        polygon: squarePolygon(31, 30),
      });
    const res = await request(app.getHttpServer())
      .get(`/api/v1/admin/zones/cities/${testCityId}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(res.status).toBe(200);
    const codes = (res.body.data as Array<{ code: string }>).map((z) => z.code);
    expect(codes).toContain('AZE-Z-LIST');
  });
});

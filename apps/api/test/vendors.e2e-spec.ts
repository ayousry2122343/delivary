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

describe('Vendors (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdSlugs: string[] = [];

  let tenantSlug: string;
  let tenantId: string;
  let accessToken: string;

  let vendorId: string;
  let branchId: string;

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

    // Sign up a tenant to get a TENANT_ADMIN token
    const result = await signupTenant('vnd');
    tenantSlug = result.slug;
    tenantId = result.tenantId;
    accessToken = result.accessToken;
  });

  afterAll(async () => {
    // Clean up vendors, branches, and working hours created during tests
    if (createdSlugs.length > 0) {
      const tenants = await prisma.tenant.findMany({
        where: { slug: { in: createdSlugs } },
        select: { id: true },
      });
      const ids = tenants.map((t) => t.id);
      if (ids.length > 0) {
        // Working hours cascade from branches, branches cascade from vendors
        await prisma.vendorWorkingHours.deleteMany({
          where: { branch: { tenantId: { in: ids } } },
        });
        await prisma.vendorBranch.deleteMany({ where: { tenantId: { in: ids } } });
        await prisma.vendor.deleteMany({ where: { tenantId: { in: ids } } });
        await prisma.refreshToken.deleteMany({ where: { tenantId: { in: ids } } });
        await prisma.user.deleteMany({ where: { tenantId: { in: ids } } });
        await prisma.tenantSubscription.deleteMany({ where: { tenantId: { in: ids } } });
        await prisma.tenant.deleteMany({ where: { id: { in: ids } } });
      }
    }
    await app.close();
  });

  async function signupTenant(
    suffix: string,
  ): Promise<{ slug: string; tenantId: string; accessToken: string }> {
    const slug = `vnd-${suffix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    createdSlugs.push(slug);
    const res = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: `VendorTest ${suffix}`,
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);
    return {
      slug,
      tenantId: res.body.data.tenant.id,
      accessToken: res.body.data.accessToken,
    };
  }

  // ─── 1. Create vendor ───

  it('POST /vendors → 201, returns created vendor', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameEn: 'Shawarma House',
        nameAr: 'بيت الشاورما',
        type: 'RESTAURANT',
        contactEmail: 'info@shawarma.test',
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      tenantId,
      nameEn: 'Shawarma House',
      nameAr: 'بيت الشاورما',
      type: 'RESTAURANT',
      slug: 'shawarma-house',
      status: 'PENDING_KYC',
      contactEmail: 'info@shawarma.test',
    });

    // Save for subsequent tests
    vendorId = res.body.data.id;
  });

  // ─── 2. List vendors (paginated) ───

  it('GET /vendors → 200, paginated list', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/vendors')
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta).toMatchObject({ total: expect.any(Number) });
  });

  // ─── 3. Get vendor by ID ───

  it('GET /vendors/:id → 200, returns vendor', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/vendors/${vendorId}`)
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(vendorId);
    expect(res.body.data.nameEn).toBe('Shawarma House');
  });

  // ─── 4. Update vendor ───

  it('PATCH /vendors/:id → 200, returns updated vendor', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/vendors/${vendorId}`)
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ nameEn: 'Shawarma Palace', isHalal: true });

    expect(res.status).toBe(200);
    expect(res.body.data.nameEn).toBe('Shawarma Palace');
    expect(res.body.data.isHalal).toBe(true);
  });

  // ─── 5. Soft-delete vendor ───

  it('DELETE /vendors/:id → 204, soft-deletes vendor', async () => {
    // Create a throwaway vendor to delete
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameEn: 'Delete Me Vendor',
        nameAr: 'احذفني',
        type: 'RESTAURANT',
      });
    expect(createRes.status).toBe(201);
    const deleteId = createRes.body.data.id;

    const res = await request(app.getHttpServer())
      .delete(`/api/v1/vendors/${deleteId}`)
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(204);

    // Confirm it is no longer returned by GET
    const getRes = await request(app.getHttpServer())
      .get(`/api/v1/vendors/${deleteId}`)
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(getRes.status).toBe(404);
  });

  // ─── 6. Create branch with working hours ───

  it('POST /vendors/:vendorId/branches → 201, returns branch with working hours', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameEn: 'Main Branch',
        nameAr: 'الفرع الرئيسي',
        latitude: 30.0444,
        longitude: 31.2357,
        avgPrepTimeMins: 25,
        workingHours: [
          { day: 'SUNDAY', openTime: '09:00', closeTime: '23:00' },
          { day: 'MONDAY', openTime: '09:00', closeTime: '23:00' },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      vendorId,
      nameEn: 'Main Branch',
      nameAr: 'الفرع الرئيسي',
      latitude: 30.0444,
      longitude: 31.2357,
      avgPrepTimeMins: 25,
      status: 'ACTIVE',
    });
    expect(res.body.data.workingHours).toHaveLength(2);
    expect(res.body.data.workingHours[0]).toMatchObject({
      day: expect.any(String),
      openTime: expect.any(String),
      closeTime: expect.any(String),
    });

    // Save for subsequent tests
    branchId = res.body.data.id;
  });

  // ─── 7. List branches ───

  it('GET /vendors/:vendorId/branches → 200, returns branches', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].vendorId).toBe(vendorId);
  });

  // ─── 8. Set working hours (PUT replaces all) ───

  it('PUT /vendors/:vendorId/branches/:branchId/working-hours → 200, replaces hours', async () => {
    const res = await request(app.getHttpServer())
      .put(`/api/v1/vendors/${vendorId}/branches/${branchId}/working-hours`)
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send([
        { day: 'SATURDAY', openTime: '10:00', closeTime: '22:00' },
        { day: 'SUNDAY', openTime: '10:00', closeTime: '22:00' },
        { day: 'MONDAY', openTime: '10:00', closeTime: '22:00' },
      ]);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data).toHaveLength(3);
    const days = res.body.data.map((h: { day: string }) => h.day);
    expect(days).toContain('SATURDAY');
    expect(days).toContain('SUNDAY');
    expect(days).toContain('MONDAY');
  });

  // ─── 9. Unauthenticated request → 401 ───

  it('GET /vendors without auth → 401', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/vendors')
      .set('X-Tenant-Slug', tenantSlug);

    expect(res.status).toBe(401);
  });

  // ─── 10. Vendor not found → 404 ───

  it('GET /vendors/:id with non-existent ID → 404', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/vendors/cuid_does_not_exist_zzzz')
      .set('X-Tenant-Slug', tenantSlug)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(404);
  });
});

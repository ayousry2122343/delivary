import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { TenantPlanTier, TenantStatus, UserRole, UserStatus } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { JwtTokenService } from '../src/modules/auth/services/jwt-token.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Admin Tenants (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtTokenService;
  const createdSlugs: string[] = [];
  const createdSuperAdminIds: string[] = [];
  let superAdminToken: string;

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

    await prisma.tenant.upsert({
      where: { slug: 'demo' },
      update: {},
      create: {
        slug: 'demo',
        name: 'Demo Delivery',
        status: TenantStatus.TRIAL,
        planTier: TenantPlanTier.STARTER,
      },
    });

    // Seed a platform super-admin (no tenantId).
    const superAdmin = await prisma.user.create({
      data: {
        role: UserRole.PLATFORM_SUPER_ADMIN,
        email: `superadmin+${Date.now()}@platform.test`,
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
  });

  afterAll(async () => {
    if (createdSlugs.length > 0) {
      const tenants = await prisma.tenant.findMany({
        where: { slug: { in: createdSlugs } },
        select: { id: true },
      });
      const ids = tenants.map((t) => t.id);
      if (ids.length > 0) {
        await prisma.refreshToken.deleteMany({ where: { tenantId: { in: ids } } });
        await prisma.user.deleteMany({ where: { tenantId: { in: ids } } });
        await prisma.tenantSubscription.deleteMany({ where: { tenantId: { in: ids } } });
        await prisma.tenant.deleteMany({ where: { id: { in: ids } } });
      }
    }
    if (createdSuperAdminIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdSuperAdminIds } } });
    }
    await app.close();
  });

  async function signupTenant(suffix: string): Promise<{ slug: string; tenantId: string; accessToken: string }> {
    const slug = `adm-${suffix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    createdSlugs.push(slug);
    const res = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: `AdmTenant ${suffix}`,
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

  it('GET /admin/tenants as super-admin → 200, returns tenants paginated', async () => {
    await signupTenant('list1');
    await signupTenant('list2');

    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/tenants')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.items)).toBe(true);
    expect(res.body.data.items.length).toBeGreaterThanOrEqual(2);
    expect(res.body.data.meta).toMatchObject({
      page: expect.any(Number),
      limit: expect.any(Number),
      total: expect.any(Number),
    });
  });

  it('GET /admin/tenants?status=TRIAL filters', async () => {
    const a = await signupTenant('filter');
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/tenants?status=TRIAL')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(res.status).toBe(200);
    const ids = (res.body.data.items as Array<{ id: string }>).map((t) => t.id);
    expect(ids).toContain(a.tenantId);
    for (const item of res.body.data.items) {
      expect(item.status).toBe('TRIAL');
    }
  });

  it('GET /admin/tenants?search=<slug> filters by slug', async () => {
    const t = await signupTenant('search');
    const res = await request(app.getHttpServer())
      .get(`/api/v1/admin/tenants?search=${t.slug}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.items.length).toBe(1);
    expect(res.body.data.items[0].slug).toBe(t.slug);
  });

  it('GET /admin/tenants/:id returns tenant + subscription', async () => {
    const t = await signupTenant('byid');
    const res = await request(app.getHttpServer())
      .get(`/api/v1/admin/tenants/${t.tenantId}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(t.tenantId);
    expect(res.body.data.subscription).toBeTruthy();
  });

  it('PATCH /admin/tenants/:id with {status: SUSPENDED} → 200, persists', async () => {
    const t = await signupTenant('suspend');

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/admin/tenants/${t.tenantId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'SUSPENDED' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('SUSPENDED');

    // Cache invalidated → tenant guard now sees suspension.
    const me = await request(app.getHttpServer())
      .get('/api/v1/tenants/me')
      .set('X-Tenant-Slug', t.slug)
      .set('Authorization', `Bearer ${t.accessToken}`);
    // TenantContextGuard isn't directly applied to /tenants/me but the resolver
    // middleware now reads SUSPENDED status — for D2 we just verify the DB row.
    const fresh = await prisma.tenant.findUnique({ where: { id: t.tenantId } });
    expect(fresh?.status).toBe('SUSPENDED');
    void me;
  });

  it('GET /admin/tenants as TENANT_ADMIN → 403', async () => {
    const t = await signupTenant('forbidden');
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/tenants')
      .set('Authorization', `Bearer ${t.accessToken}`);
    expect(res.status).toBe(403);
  });

  it('GET /admin/tenants without auth → 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/admin/tenants');
    expect(res.status).toBe(401);
  });

  it('GET /admin/tenants/<unknown> → 404', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/tenants/cuid_does_not_exist_zzzz')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(res.status).toBe(404);
  });
});

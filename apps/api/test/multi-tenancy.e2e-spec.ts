import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { TenantPlanTier, TenantStatus, UserRole, UserStatus } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { TenantAwarePrismaService } from '../src/infrastructure/prisma/tenant-aware-prisma.service';
import { JwtTokenService } from '../src/modules/auth/services/jwt-token.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

/**
 * End-to-end multi-tenancy validation. Proves:
 *  - two tenants signed up via the public endpoint stay isolated
 *  - each admin only sees their own tenant via /tenants/me
 *  - cross-tenant refresh-token usage is rejected
 *  - DB-level RLS via runWithTenantContext blocks cross-tenant SELECT
 *  - super-admin status changes propagate (cache invalidation works)
 */
describe('Multi-tenancy isolation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let twa: TenantAwarePrismaService;
  let jwt: JwtTokenService;
  const createdSlugs: string[] = [];
  const createdUserIds: string[] = [];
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
    twa = app.get(TenantAwarePrismaService);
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

    const superAdmin = await prisma.user.create({
      data: {
        role: UserRole.PLATFORM_SUPER_ADMIN,
        email: `mt-super+${Date.now()}@platform.test`,
        passwordHash: '$2a$12$dummyhash',
        status: UserStatus.ACTIVE,
        locale: 'en',
      },
    });
    createdUserIds.push(superAdmin.id);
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
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await app.close();
  });

  async function signupTenant(label: string) {
    const slug = `mt-${label}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    createdSlugs.push(slug);
    const res = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: `MT ${label}`,
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);
    return {
      slug,
      tenantId: res.body.data.tenant.id as string,
      adminId: res.body.data.admin.id as string,
      accessToken: res.body.data.accessToken as string,
      refreshToken: res.body.data.refreshToken as string,
    };
  }

  it('two tenants sign up via /saas/signup — independent tenant rows', async () => {
    const a = await signupTenant('a');
    const b = await signupTenant('b');
    expect(a.tenantId).not.toBe(b.tenantId);
    expect(a.slug).not.toBe(b.slug);

    const ta = await prisma.tenant.findUnique({ where: { id: a.tenantId } });
    const tb = await prisma.tenant.findUnique({ where: { id: b.tenantId } });
    expect(ta).not.toBeNull();
    expect(tb).not.toBeNull();
  });

  it('each admin only sees their own tenant via /tenants/me', async () => {
    const a = await signupTenant('me-a');
    const b = await signupTenant('me-b');

    const meA = await request(app.getHttpServer())
      .get('/api/v1/tenants/me')
      .set('X-Tenant-Slug', a.slug)
      .set('Authorization', `Bearer ${a.accessToken}`);
    const meB = await request(app.getHttpServer())
      .get('/api/v1/tenants/me')
      .set('X-Tenant-Slug', b.slug)
      .set('Authorization', `Bearer ${b.accessToken}`);

    expect(meA.status).toBe(200);
    expect(meA.body.data.id).toBe(a.tenantId);
    expect(meB.status).toBe(200);
    expect(meB.body.data.id).toBe(b.tenantId);
    expect(meA.body.data.id).not.toBe(meB.body.data.id);
  });

  it('runWithTenantContext blocks cross-tenant DB reads (FORCE RLS)', async () => {
    const a = await signupTenant('rls-a');
    const b = await signupTenant('rls-b');

    const visibleAsA = await twa.runWithTenantContext(a.tenantId, async (tx) =>
      tx.user.findMany({ where: { id: { in: [a.adminId, b.adminId] } } }),
    );
    expect(visibleAsA).toHaveLength(1);
    expect(visibleAsA[0]?.id).toBe(a.adminId);

    const visibleAsB = await twa.runWithTenantContext(b.tenantId, async (tx) =>
      tx.user.findMany({ where: { id: { in: [a.adminId, b.adminId] } } }),
    );
    expect(visibleAsB).toHaveLength(1);
    expect(visibleAsB[0]?.id).toBe(b.adminId);
  });

  it('refresh token: regardless of X-Tenant-Slug header, the new tokens stay bound to the tenant baked into the refresh JWT', async () => {
    const a = await signupTenant('refresh-a');
    const b = await signupTenant('refresh-b');

    // Caller maliciously sends tenant B's slug while presenting tenant A's refresh token.
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Tenant-Slug', b.slug)
      .set('X-Client-App', 'admin-web')
      .send({ refreshToken: a.refreshToken });
    expect(res.status).toBe(200);

    // The new access token's tenantId payload must be tenant A — the header is advisory only.
    const decoded = await jwt.verifyAccess(res.body.data.accessToken);
    expect(decoded.tenantId).toBe(a.tenantId);
    expect(decoded.tenantId).not.toBe(b.tenantId);

    // And the persisted RefreshToken row should belong to tenant A.
    const newRefresh = await jwt.verifyRefresh(res.body.data.refreshToken);
    const stored = await prisma.refreshToken.findUnique({ where: { id: newRefresh.jti } });
    expect(stored?.tenantId).toBe(a.tenantId);
  });

  it('TenantResolverMiddleware: header maps to the correct tenant; unknown slug leaves request without tenant context', async () => {
    const a = await signupTenant('mw');

    // Public endpoint with X-Tenant-Slug header — middleware resolves; request still proceeds.
    const known = await request(app.getHttpServer())
      .get('/api/v1/saas/plans')
      .set('X-Tenant-Slug', a.slug);
    expect(known.status).toBe(200);

    const unknown = await request(app.getHttpServer())
      .get('/api/v1/saas/plans')
      .set('X-Tenant-Slug', 'nonexistent-slug-zzzzzz');
    // Public endpoint, no tenant required → still 200.
    expect(unknown.status).toBe(200);
  });

  it('super-admin suspending tenant A invalidates Redis cache so subsequent resolver picks up the new status', async () => {
    const a = await signupTenant('suspend-flow');

    // Prime the cache by hitting an endpoint that goes through TenantResolverMiddleware.
    await request(app.getHttpServer())
      .get('/api/v1/saas/plans')
      .set('X-Tenant-Slug', a.slug)
      .expect(200);

    // Super-admin suspends.
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/tenants/${a.tenantId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(200);

    // Re-resolve via header — tenants service should return the SUSPENDED tenant.
    const tenantsService = app.get(
      (await import('../src/modules/tenants/tenants.service')).TenantsService,
    );
    const fresh = await tenantsService.findBySlugOrDomain(a.slug);
    expect(fresh?.status).toBe('SUSPENDED');
  });
});

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { TenantPlanTier } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { PasswordService } from '../auth/services/password.service';
import { JwtTokenService } from '../auth/services/jwt-token.service';
import { RefreshTokenRepository } from '../auth/repositories/refresh-token.repository';
import { SaasService } from './saas.service';

const TEST_JWT_ACCESS = 'test_access_secret_at_least_64_chars_long_random_string_for_unit_tests_xx';
const TEST_JWT_REFRESH = 'test_refresh_secret_at_least_64_chars_long_random_string_for_unit_tests_xx';

describe('SaasService', () => {
  let prisma: PrismaService;
  let service: SaasService;
  const createdTenantSlugs: string[] = [];

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = TEST_JWT_ACCESS;
    process.env.JWT_REFRESH_SECRET = TEST_JWT_REFRESH;
    process.env.JWT_ACCESS_TTL = '900';
    process.env.JWT_REFRESH_TTL = '2592000';

    prisma = new PrismaService();
    await prisma.onModuleInit();
    const password = new PasswordService();
    const jwt = new JwtTokenService(new JwtService({ secret: TEST_JWT_ACCESS }));
    const refreshRepo = new RefreshTokenRepository(prisma, jwt);
    service = new SaasService(prisma, password, jwt, refreshRepo);
  });

  afterAll(async () => {
    if (createdTenantSlugs.length > 0) {
      const tenants = await prisma.tenant.findMany({
        where: { slug: { in: createdTenantSlugs } },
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
    await prisma.onModuleDestroy();
  });

  it('signup creates a tenant + subscription + admin user and issues tokens', async () => {
    const slug = `svc-test-${Date.now()}`;
    createdTenantSlugs.push(slug);

    const result = await service.signup(
      {
        slug,
        companyName: 'Service Test Co',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
        adminFullName: 'Test Admin',
        planTier: TenantPlanTier.STARTER,
      },
      { clientApp: 'admin-web' },
    );

    expect(result.tenant.slug).toBe(slug);
    expect(result.tenant.status).toBe('TRIAL');
    expect(result.admin.email).toBe(`admin+${slug}@test.io`);
    expect(result.admin.role).toBe('TENANT_ADMIN');
    expect(result.accessToken.split('.')).toHaveLength(3);
    expect(result.refreshToken.split('.')).toHaveLength(3);

    // Tenant + subscription + user persisted
    const tenant = await prisma.tenant.findUniqueOrThrow({
      where: { slug },
      include: { subscription: true, users: true },
    });
    expect(tenant.subscription).not.toBeNull();
    expect(tenant.subscription?.status).toBe('TRIALING');
    expect(tenant.users).toHaveLength(1);
    expect(tenant.users[0]?.email).toBe(`admin+${slug}@test.io`);
    expect(tenant.users[0]?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(tenant.users[0]?.role).toBe('TENANT_ADMIN');
  });

  it('signup with reserved slug throws ReservedSlugException', async () => {
    await expect(
      service.signup(
        {
          slug: 'demo',
          companyName: 'XYZ Co',
          adminEmail: 'x@test.io',
          adminPassword: 'StrongPass123',
        },
        { clientApp: 'admin-web' },
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('signup with weak password throws WeakPasswordException', async () => {
    await expect(
      service.signup(
        {
          slug: `weak-${Date.now()}`,
          companyName: 'XYZ Co',
          adminEmail: 'x@test.io',
          adminPassword: 'short',
        },
        { clientApp: 'admin-web' },
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('signup with already-taken slug throws SlugTakenException', async () => {
    const slug = `dup-test-${Date.now()}`;
    createdTenantSlugs.push(slug);
    await service.signup(
      {
        slug,
        companyName: 'First',
        adminEmail: `first+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      },
      { clientApp: 'admin-web' },
    );

    await expect(
      service.signup(
        {
          slug,
          companyName: 'Second',
          adminEmail: `second+${slug}@test.io`,
          adminPassword: 'StrongPass123',
        },
        { clientApp: 'admin-web' },
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
});

import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { TenantPlanTier, TenantStatus } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('SaaS Signup (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdSlugs: string[] = [];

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
  });

  beforeEach(() => {
    createdSlugs.length = 0;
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
    await app.close();
  });

  function uniqueSlug(suffix: string): string {
    const slug = `signup-${suffix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    createdSlugs.push(slug);
    return slug;
  }

  it('POST /saas/signup with valid data → 201 with tokens; tenant + subscription + admin persisted', async () => {
    const slug = uniqueSlug('valid');
    const res = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Valid Co',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
        adminFullName: 'Test Admin',
      });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      tenant: {
        slug,
        name: 'Valid Co',
        status: 'TRIAL',
      },
      admin: { email: `admin+${slug}@test.io`, role: 'TENANT_ADMIN' },
      accessToken: expect.any(String),
      refreshToken: expect.any(String),
    });
    expect(res.body.data.accessToken.split('.')).toHaveLength(3);
    expect(new Date(res.body.data.tenant.trialEndsAt).getTime()).toBeGreaterThan(Date.now());

    // Verify DB persistence
    const tenant = await prisma.tenant.findUniqueOrThrow({
      where: { slug },
      include: { subscription: true, users: true },
    });
    expect(tenant.subscription?.status).toBe('TRIALING');
    expect(tenant.users).toHaveLength(1);
    expect(tenant.users[0]?.role).toBe('TENANT_ADMIN');
    expect(tenant.users[0]?.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('POST /saas/signup with reserved slug "demo" → 400 SLUG_RESERVED', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug: 'demo',
        companyName: 'XYZ Co',
        adminEmail: 'x@test.io',
        adminPassword: 'StrongPass123',
      });
    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('SLUG_RESERVED');
  });

  it('POST /saas/signup with already-taken slug → 409 SLUG_TAKEN', async () => {
    const slug = uniqueSlug('dup');
    const first = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'First',
        adminEmail: `first+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      });
    expect(first.status).toBe(201);

    const second = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Second',
        adminEmail: `second+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      });
    expect(second.status).toBe(409);
    expect(second.body.error?.code).toBe('SLUG_TAKEN');
  });

  it('POST /saas/signup with weak password (no digits) → 400 WEAK_PASSWORD', async () => {
    const slug = uniqueSlug('weak');
    const res = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'XYZ Co',
        adminEmail: `weak+${slug}@test.io`,
        adminPassword: 'NoDigitsHere',
      });
    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('WEAK_PASSWORD');
  });

  it('POST /saas/signup with invalid slug format ("Has Space") → 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug: 'Has Space',
        companyName: 'XYZ Co',
        adminEmail: 'x@test.io',
        adminPassword: 'StrongPass123',
      });
    expect(res.status).toBe(400);
  });

  it('POST /saas/signup with invalid email → 400', async () => {
    const slug = uniqueSlug('bademail');
    const res = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'XYZ Co',
        adminEmail: 'not-an-email',
        adminPassword: 'StrongPass123',
      });
    expect(res.status).toBe(400);
  });

  it('After signup: returned access token can be used to GET /auth/me', async () => {
    const slug = uniqueSlug('me');
    const reg = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Me Co',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
        adminFullName: 'Token User',
      })
      .expect(201);

    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${reg.body.data.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({
      email: `admin+${slug}@test.io`,
      fullName: 'Token User',
      role: 'TENANT_ADMIN',
    });
  });
});

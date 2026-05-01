import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { TenantPlanTier, TenantStatus } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Tenants Me (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;
  const createdSlugs: string[] = [];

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

  async function signupTenant(): Promise<{
    slug: string;
    accessToken: string;
    tenantId: string;
  }> {
    const slug = `tme-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    createdSlugs.push(slug);
    const res = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: `Tenant ${slug}`,
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
        adminFullName: 'Tenant Admin',
      })
      .expect(201);
    return {
      slug,
      accessToken: res.body.data.accessToken,
      tenantId: res.body.data.tenant.id,
    };
  }

  it('GET /tenants/me returns the admin\'s own tenant', async () => {
    const { slug, accessToken } = await signupTenant();

    const res = await request(app.getHttpServer())
      .get('/api/v1/tenants/me')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      slug,
      status: 'TRIAL',
      planTier: 'STARTER',
    });
    expect(res.body.data.subscription).toMatchObject({
      status: 'TRIALING',
      planTier: 'STARTER',
    });
  });

  it('PATCH /tenants/me with {name} updates name', async () => {
    const { slug, accessToken } = await signupTenant();

    const patch = await request(app.getHttpServer())
      .patch('/api/v1/tenants/me')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Renamed Co' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.name).toBe('Renamed Co');

    const fresh = await prisma.tenant.findUnique({ where: { slug } });
    expect(fresh?.name).toBe('Renamed Co');
  });

  it('PATCH /tenants/me with {branding} updates brandingJson', async () => {
    const { slug, accessToken } = await signupTenant();

    const patch = await request(app.getHttpServer())
      .patch('/api/v1/tenants/me')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ branding: { primary_color: '#000000', logo_url: 'https://x.test/logo.png' } });
    expect(patch.status).toBe(200);
    expect(patch.body.data.branding).toMatchObject({ primary_color: '#000000' });

    const fresh = await prisma.tenant.findUnique({ where: { slug } });
    expect((fresh?.brandingJson as Record<string, unknown>).primary_color).toBe('#000000');
  });

  it('GET /tenants/me as a CUSTOMER role user → 403', async () => {
    // Sign up tenant first, then phone-OTP login as a customer in that tenant.
    const { slug } = await signupTenant();

    const phone = `+20188877${String(Date.now()).slice(-4)}`;
    const send = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone })
      .expect(202);
    const code = mockSms.sentMessages[mockSms.sentMessages.length - 1].body.match(/\d{6}/)![0];
    const verify = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: send.body.data.challengeId, code })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get('/api/v1/tenants/me')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${verify.body.data.accessToken}`);
    expect(res.status).toBe(403);
  });

  it('GET /tenants/me without auth → 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/tenants/me');
    expect(res.status).toBe(401);
  });

  it('GET /tenants/me/usage returns current-month metrics with plan limits', async () => {
    const { slug, accessToken } = await signupTenant();
    const res = await request(app.getHttpServer())
      .get('/api/v1/tenants/me/usage')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      period: expect.stringMatching(/^\d{4}-\d{2}$/),
      metrics: { ORDERS: 0, VENDORS: 0, DRIVERS: 0, ADMIN_USERS: 0 },
      limits: {
        ORDERS: expect.any(Number),
        VENDORS: expect.any(Number),
        DRIVERS: expect.any(Number),
        ADMIN_USERS: expect.any(Number),
      },
    });
  });
});

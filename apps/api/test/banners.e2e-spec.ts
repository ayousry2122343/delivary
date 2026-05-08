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

describe('Banners (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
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

    slug = `banners-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Banner Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    const customerUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        email: `cust+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Banner Customer',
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
      await prisma.banner.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await app.close();
  });

  let bannerId1: string;
  let bannerId2: string;

  it('POST /marketing/banners — create first banner → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/marketing/banners')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        titleEn: 'Summer Sale',
        titleAr: 'تخفيضات الصيف',
        imageUrl: 'https://cdn.example.com/summer.jpg',
        linkUrl: 'https://app.example.com/sale',
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      titleEn: 'Summer Sale',
      status: 'ACTIVE',
      position: 0,
    });
    bannerId1 = res.body.data.id;
  });

  it('POST /marketing/banners — create second banner → 201, position=1', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/marketing/banners')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        titleEn: 'Free Delivery',
        titleAr: 'توصيل مجاني',
        imageUrl: 'https://cdn.example.com/delivery.jpg',
      })
      .expect(201);

    expect(res.body.data.position).toBe(1);
    bannerId2 = res.body.data.id;
  });

  it('GET /marketing/banners — admin lists all → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/banners')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
    expect(res.body.meta.total).toBe(2);
  });

  it('GET /marketing/banners/active — customer gets active banners → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/banners/active')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
    expect(res.body.data[0].position).toBeLessThanOrEqual(res.body.data[1].position);
  });

  it('PATCH /marketing/banners/reorder — swap positions → 200', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/marketing/banners/reorder')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [
          { id: bannerId1, position: 1 },
          { id: bannerId2, position: 0 },
        ],
      })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/banners/active')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data[0].id).toBe(bannerId2);
  });

  it('PATCH /marketing/banners/:id — deactivate banner → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/marketing/banners/${bannerId2}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'INACTIVE' })
      .expect(200);

    expect(res.body.data.status).toBe('INACTIVE');
  });

  it('GET /marketing/banners/active — inactive banner excluded → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/marketing/banners/active')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].id).toBe(bannerId1);
  });

  it('DELETE /marketing/banners/:id — delete banner → 200', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/marketing/banners/${bannerId2}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.success).toBe(true);
  });

  it('POST /marketing/banners — 401 without auth', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/marketing/banners')
      .set('X-Tenant-Slug', slug)
      .send({ titleEn: 't', titleAr: 't', imageUrl: 'x' })
      .expect(401);
  });
});

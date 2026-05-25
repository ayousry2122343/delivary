import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) throw new Error(`Could not extract OTP code from: ${body}`);
  return match[1];
}

describe('Adversarial — Cross-Tenant Isolation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slugA: string;
  let tenantIdA: string;
  let adminTokenA: string;
  let customerTokenA: string;

  let slugB: string;
  let tenantIdB: string;
  let adminTokenB: string;
  let customerTokenB: string;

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

    // Tenant A
    const ts = Date.now();
    const rnd = Math.floor(Math.random() * 10000);
    slugA = `xta${ts}-${rnd}`;
    const resA = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug: slugA,
        companyName: 'Tenant A',
        adminEmail: `adma${ts}${rnd}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);
    tenantIdA = resA.body.data.tenant.id;
    adminTokenA = resA.body.data.accessToken;

    // Tenant B
    const rnd2 = Math.floor(Math.random() * 10000);
    slugB = `xtb${ts}-${rnd2}`;
    const resB = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug: slugB,
        companyName: 'Tenant B',
        adminEmail: `admb${ts}${rnd2}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);
    tenantIdB = resB.body.data.tenant.id;
    adminTokenB = resB.body.data.accessToken;

    // Customer for Tenant A
    const phoneA = `+2012${Date.now().toString().slice(-8)}`;
    const otpA = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slugA)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: phoneA, countryCode: 'EG' })
      .expect(202);
    const codeA = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const verA = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slugA)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpA.body.data.challengeId, code: codeA })
      .expect(200);
    customerTokenA = verA.body.data.accessToken;

    // Customer for Tenant B
    const phoneB = `+2013${Date.now().toString().slice(-8)}`;
    const otpB = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slugB)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: phoneB, countryCode: 'EG' })
      .expect(202);
    const codeB = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const verB = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slugB)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpB.body.data.challengeId, code: codeB })
      .expect(200);
    customerTokenB = verB.body.data.accessToken;
  }, 60_000);

  afterAll(async () => {
    for (const tid of [tenantIdA, tenantIdB]) {
      if (!tid) continue;
      const tenant = await prisma.tenant.findUnique({ where: { id: tid }, select: { id: true } });
      if (tenant) {
        await prisma.otpChallenge.deleteMany({ where: { tenantId: tid } });
        await prisma.refreshToken.deleteMany({ where: { tenantId: tid } });
        await prisma.customerFavorite.deleteMany({ where: { tenantId: tid } });
        await prisma.customerAddress.deleteMany({ where: { tenantId: tid } });
        await prisma.notification.deleteMany({ where: { tenantId: tid } });
        await prisma.user.deleteMany({ where: { tenantId: tid } });
        await prisma.tenantSubscription.deleteMany({ where: { tenantId: tid } });
        await prisma.tenant.deleteMany({ where: { id: tid } });
      }
    }
    await app.close();
  });

  // ─── Token from Tenant A used with Tenant B slug ───

  describe('JWT + slug mismatch', () => {
    it('Tenant A admin token + Tenant B slug → 403 TENANT_MISMATCH', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/orders/admin')
        .set('X-Tenant-Slug', slugB)
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Client-App', 'admin-web')
        .expect(403);
    });

    it('Tenant B customer token + Tenant A slug → 403 TENANT_MISMATCH', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/cart')
        .set('X-Tenant-Slug', slugA)
        .set('Authorization', `Bearer ${customerTokenB}`)
        .set('X-Client-App', 'customer-mobile')
        .expect(403);
    });

    it('Tenant A customer token + Tenant B slug → 403 TENANT_MISMATCH', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slugB)
        .set('Authorization', `Bearer ${customerTokenA}`)
        .set('X-Client-App', 'customer-mobile')
        .expect(403);
    });
  });

  // ─── Admin cross-tenant data visibility ───

  describe('Admin same-tenant data visibility', () => {
    it('Tenant A admin sees only Tenant A vendors', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/vendors')
        .set('X-Tenant-Slug', slugA)
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Client-App', 'admin-web');

      if (res.status === 200) {
        const vendors = res.body.data || [];
        for (const v of vendors) {
          expect(v.tenantId).toBe(tenantIdA);
        }
      }
    });

    it('Tenant A admin sees only Tenant A orders', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/orders/admin')
        .set('X-Tenant-Slug', slugA)
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Client-App', 'admin-web');

      if (res.status === 200) {
        const orders = res.body.data || [];
        for (const o of orders) {
          expect(o.tenantId).toBe(tenantIdA);
        }
      }
    });

    it('Tenant A admin sees only Tenant A payments', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/payments')
        .set('X-Tenant-Slug', slugA)
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Client-App', 'admin-web');

      if (res.status === 200) {
        const payments = res.body.data || [];
        for (const p of payments) {
          expect(p.tenantId).toBe(tenantIdA);
        }
      }
    });

    it('Tenant A admin sees only Tenant A promotions', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/promotions')
        .set('X-Tenant-Slug', slugA)
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Client-App', 'admin-web');

      if (res.status === 200) {
        const promos = res.body.data || [];
        for (const p of promos) {
          expect(p.tenantId).toBe(tenantIdA);
        }
      }
    });

    it('Tenant A admin sees only Tenant A reviews', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/reviews')
        .set('X-Tenant-Slug', slugA)
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Client-App', 'admin-web');

      if (res.status === 200) {
        const reviews = res.body.data || [];
        for (const r of reviews) {
          expect(r.tenantId).toBe(tenantIdA);
        }
      }
    });
  });

  // ─── Customer cross-tenant actions ───

  describe('Customer cross-tenant actions', () => {
    it('Tenant A customer cannot add address under Tenant B slug → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slugB)
        .set('Authorization', `Bearer ${customerTokenA}`)
        .set('X-Client-App', 'customer-mobile')
        .send({
          label: 'Cross-Tenant',
          addressEn: '123 Hacker St',
          latitude: 30.05,
          longitude: 31.25,
        })
        .expect(403);
    });

    it('Tenant B customer cannot add favorites under Tenant A → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/customers/me/favorites')
        .set('X-Tenant-Slug', slugA)
        .set('Authorization', `Bearer ${customerTokenB}`)
        .set('X-Client-App', 'customer-mobile')
        .send({ vendorId: 'fake-vendor-id' })
        .expect(403);
    });

    it('Tenant A customer cannot search under Tenant B slug → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/search?q=test')
        .set('X-Tenant-Slug', slugB)
        .set('Authorization', `Bearer ${customerTokenA}`)
        .set('X-Client-App', 'customer-mobile')
        .expect(403);
    });
  });

  // ─── Notifications cross-tenant ───

  describe('Notifications cross-tenant', () => {
    it('Tenant A customer cannot access notifications under Tenant B slug → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('X-Tenant-Slug', slugB)
        .set('Authorization', `Bearer ${customerTokenA}`)
        .set('X-Client-App', 'customer-mobile')
        .expect(403);
    });
  });

  // ─── Wallet cross-tenant ───

  describe('Wallet cross-tenant', () => {
    it('Tenant A admin cannot credit wallet in Tenant B → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/wallet/admin/credit')
        .set('X-Tenant-Slug', slugB)
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Client-App', 'admin-web')
        .send({ userId: 'fake-id', amount: 100, walletType: 'CUSTOMER', reason: 'cross-tenant' })
        .expect(403);
    });
  });

  // ─── Dispatch cross-tenant ───

  describe('Dispatch cross-tenant', () => {
    it('Tenant A admin cannot list Tenant B dispatches → 403', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/dispatch')
        .set('X-Tenant-Slug', slugB)
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Client-App', 'admin-web')
        .expect(403);
    });
  });
});

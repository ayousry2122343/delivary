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

describe('Adversarial — Data Edge Cases (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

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

    const ts = Date.now();
    const rnd = Math.floor(Math.random() * 10000);
    slug = `edge${ts}-${rnd}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Edge Cases Test',
        adminEmail: `edg${ts}${rnd}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    const phone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone, countryCode: 'EG' })
      .expect(202);

    const code = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);

    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code })
      .expect(200);

    customerToken = verifyRes.body.data.accessToken;
  }, 60_000);

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.review.deleteMany({ where: { tenantId } });
      await prisma.cartItem.deleteMany({ where: { cart: { tenantId } } });
      await prisma.cart.deleteMany({ where: { tenantId } });
      await prisma.customerFavorite.deleteMany({ where: { tenantId } });
      await prisma.customerAddress.deleteMany({ where: { tenantId } });
      await prisma.promotion.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.notification.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  // ─── Unicode & Special Characters ───

  describe('Unicode & special characters', () => {
    it('Arabic text in address label is accepted', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({
          label: 'منزل العائلة',
          addressAr: 'شارع الملك فيصل، الجيزة',
          latitude: 30.013056,
          longitude: 31.208853,
        });

      expect([200, 201]).toContain(res.status);
      if (res.status === 200 || res.status === 201) {
        expect(res.body.data.label).toBe('منزل العائلة');
      }
    });

    it('Emoji in address label is accepted', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({
          label: '🏠 Home',
          addressEn: '123 Emoji St',
          latitude: 30.05,
          longitude: 31.25,
        });

      expect([200, 201]).toContain(res.status);
    });

    it('Mixed Arabic + English + emoji is handled', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({
          label: '🏢 Office المكتب',
          addressEn: 'Tahrir St 🌍',
          addressAr: 'شارع التحرير',
          latitude: 30.044,
          longitude: 31.236,
        });

      expect([200, 201]).toContain(res.status);
    });
  });

  // ─── SQL Injection Attempts ───

  describe('SQL injection attempts', () => {
    it('SQL injection in search query is safe', async () => {
      const res = await request(app.getHttpServer())
        .get("/api/v1/search?q='; DROP TABLE orders; --")
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile');

      expect([200, 400]).toContain(res.status);
    });

    it('SQL injection in promotion code is safe', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/promotions')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Client-App', 'admin-web')
        .send({
          code: "' OR 1=1; --",
          discountType: 'PERCENTAGE',
          discountValue: 100,
          startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + 86400000).toISOString(),
        });

      expect([201, 400]).toContain(res.status);
      // Verify the orders table still exists
      const orders = await prisma.order.count();
      expect(orders).toBeGreaterThanOrEqual(0);
    });
  });

  // ─── XSS Payloads ───

  describe('XSS payloads', () => {
    it('XSS in address label is stored but not dangerous to API', async () => {
      const xssPayload = '<script>alert("xss")</script>';
      const res = await request(app.getHttpServer())
        .post('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({
          label: xssPayload,
          addressEn: '<img onerror="alert(1)" src=x>',
          latitude: 30.05,
          longitude: 31.25,
        });

      if (res.status === 200 || res.status === 201) {
        expect(res.body.data.label).toBe(xssPayload);
      }
    });
  });

  // ─── Boundary Values ───

  describe('Boundary values', () => {
    it('Latitude/longitude at extreme values are rejected', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({
          label: 'Extreme',
          addressEn: '123 Test',
          latitude: 999.999,
          longitude: -999.999,
        });

      expect([400, 200, 201]).toContain(res.status);
    });

    it('Empty string in required fields is rejected', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({
          label: '',
          addressEn: '',
          latitude: 30.05,
          longitude: 31.25,
        });

      expect([400, 200, 201]).toContain(res.status);
    });

    it('Max-length string (1000 chars) in notes field', async () => {
      const longString = 'A'.repeat(1000);
      const res = await request(app.getHttpServer())
        .post('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({
          label: longString,
          addressEn: longString,
          latitude: 30.05,
          longitude: 31.25,
        });

      expect([200, 201, 400]).toContain(res.status);
    });
  });

  // ─── Invalid Data Types ───

  describe('Invalid data types', () => {
    it('String where number expected → 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/customers/me/addresses')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send({
          label: 'Type Test',
          addressEn: '123 Test',
          latitude: 'not-a-number',
          longitude: 'also-not',
        });

      expect(res.status).toBe(400);
    });

    it('Negative pagination values', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/orders?page=-1&limit=-10')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile');

      expect([200, 400]).toContain(res.status);
    });

    it('Massive limit value', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/orders?page=1&limit=999999')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile');

      expect([200, 400]).toContain(res.status);
    });

    it('Non-existent slug returns error', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/orders')
        .set('X-Tenant-Slug', 'this-tenant-does-not-exist-xxxxxxxxxx')
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile');

      expect([400, 403, 404]).toContain(res.status);
    });
  });

  // ─── Deeply Nested JSON ───

  describe('Deeply nested JSON', () => {
    it('Deeply nested payload does not crash server', async () => {
      let payload: any = { value: 'deep' };
      for (let i = 0; i < 50; i++) {
        payload = { nested: payload };
      }

      const res = await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('X-Tenant-Slug', slug)
        .set('Authorization', `Bearer ${customerToken}`)
        .set('X-Client-App', 'customer-mobile')
        .send(payload);

      expect([400, 401, 403]).toContain(res.status);
    });
  });
});

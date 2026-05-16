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

describe('Corporate Invoices (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let accountId: string;
  let invoiceId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= 'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??= 'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER).useValue(mockSms).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    slug = `corp-inv-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'Invoice Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);
    adminToken = signupRes.body.data.accessToken;

    const tenant = await prisma.tenant.findUnique({ where: { slug } });
    tenantId = tenant!.id;

    const acctRes = await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Invoice Corp', billingEmail: 'b@i.com', contactPerson: 'A', contactEmail: 'a@i.com' })
      .expect(201);
    accountId = acctRes.body.data.id;

    const custPhone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: custPhone, countryCode: 'EG' })
      .expect(202);
    const code = mockSms.sentMessages[mockSms.sentMessages.length - 1].body.match(/code is (\d{6})/)?.[1];
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code })
      .expect(200);
    const customerId = verifyRes.body.data.user.id;

    const vendor = await prisma.vendor.create({
      data: { tenantId, nameEn: 'Inv Vendor', nameAr: 'بائع', slug: `inv-v-${Date.now()}` },
    });

    const membership = await prisma.corporateMembership.create({
      data: { corporateAccountId: accountId, userId: customerId, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() },
    });

    const order = await prisma.order.create({
      data: {
        tenantId, userId: customerId, vendorId: vendor.id, orderNumber: `INV-ORD-${Date.now()}`,
        subtotal: 200, total: 200, status: 'DELIVERED',
      },
    });

    await prisma.corporateOrderTag.create({
      data: { orderId: order.id, corporateAccountId: accountId, membershipId: membership.id },
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('POST /corporate/accounts/:id/invoices/generate — generates invoice', async () => {
    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString();

    const res = await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/invoices/generate`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ periodStart, periodEnd })
      .expect(201);

    expect(res.body.data.status).toBe('DRAFT');
    expect(res.body.data.subtotal).toBe(200);
    expect(res.body.data.tax).toBeCloseTo(28, 0);
    expect(res.body.data.total).toBeCloseTo(228, 0);
    invoiceId = res.body.data.id;
  });

  it('GET /corporate/accounts/:id/invoices — lists invoices', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/invoices`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.meta.total).toBe(1);
  });

  it('GET /corporate/accounts/:id/invoices/:invoiceId — returns detail', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/invoices/${invoiceId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.lineItems).toBeDefined();
    expect(res.body.data.lineItems.length).toBe(1);
  });

  it('PATCH /corporate/accounts/:id/invoices/:invoiceId/status — issues invoice', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}/invoices/${invoiceId}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ISSUED' })
      .expect(200);

    expect(res.body.data.status).toBe('ISSUED');
    expect(res.body.data.issuedAt).toBeTruthy();
    expect(res.body.data.dueAt).toBeTruthy();
  });

  it('GET /corporate/accounts/:id/invoices/:invoiceId/statement — returns statement', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/invoices/${invoiceId}/statement`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.invoiceNumber).toBeTruthy();
    expect(res.body.data.account).toBeDefined();
    expect(res.body.data.lineItems.length).toBe(1);
  });

  it('PATCH — marks invoice as paid', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}/invoices/${invoiceId}/status`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PAID' })
      .expect(200);

    expect(res.body.data.status).toBe('PAID');
    expect(res.body.data.paidAt).toBeTruthy();
  });
});

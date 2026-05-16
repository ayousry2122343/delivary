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

describe('Corporate Reports (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let accountId: string;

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

    slug = `corp-rpt-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'Reports Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);
    adminToken = signupRes.body.data.accessToken;

    const tenant = await prisma.tenant.findUnique({ where: { slug } });
    tenantId = tenant!.id;

    const acctRes = await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Reports Corp', billingEmail: 'b@rpt.com', contactPerson: 'A', contactEmail: 'a@rpt.com', monthlyBudgetCap: 50000 })
      .expect(201);
    accountId = acctRes.body.data.id;

    const deptRes = await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/departments`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Marketing', code: 'MKT', monthlyBudget: 20000 })
      .expect(201);
    const deptId = deptRes.body.data.id;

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
      data: { tenantId, nameEn: 'Report Vendor', nameAr: 'بائع تقرير', slug: `rv-${Date.now()}` },
    });

    const membership = await prisma.corporateMembership.create({
      data: { corporateAccountId: accountId, userId: customerId, departmentId: deptId, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() },
    });

    const order = await prisma.order.create({
      data: {
        tenantId, userId: customerId, vendorId: vendor.id, orderNumber: `RPT-ORD-${Date.now()}`,
        subtotal: 150, total: 150, status: 'DELIVERED',
      },
    });

    await prisma.corporateOrderTag.create({
      data: { orderId: order.id, corporateAccountId: accountId, departmentId: deptId, membershipId: membership.id },
    });

    const monthKey = new Date().toISOString().slice(0, 7);
    await prisma.corporateSpendingRecord.create({
      data: { membershipId: membership.id, period: 'MONTHLY', periodKey: monthKey, totalSpent: 150 },
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /corporate/accounts/:id/reports/spending — returns spending data', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/reports/spending`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.totalSpending).toBe(150);
    expect(res.body.data.orderCount).toBe(1);
    expect(res.body.data.byDepartment.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /corporate/accounts/:id/reports/budget-utilization — returns utilization', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/reports/budget-utilization`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.accountBudgetCap).toBe(50000);
    expect(res.body.data.totalSpent).toBeGreaterThanOrEqual(150);
    expect(res.body.data.departments.length).toBe(1);
    expect(res.body.data.departments[0].spent).toBeGreaterThanOrEqual(150);
  });

  it('GET /corporate/accounts/:id/reports/top-items — returns top vendors/items', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/reports/top-items`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.topVendors).toBeDefined();
    expect(res.body.data.topItems).toBeDefined();
  });

  it('GET /corporate/accounts/:id/reports/export — returns CSV', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/reports/export`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('Order Number,Date,Department,Employee,Amount');
    expect(res.text.split('\n').length).toBeGreaterThanOrEqual(2);
  });

  it('GET /corporate/accounts/:id/reports/spending?from=&to= — filters by date', async () => {
    const future = new Date(Date.now() + 86400000 * 30).toISOString();
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/reports/spending?from=${future}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.orderCount).toBe(0);
  });
});

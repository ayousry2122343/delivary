import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';
import { CorporateOrdersService } from '../src/modules/corporate/services/corporate-orders.service';

process.env.THROTTLER_DISABLED = '1';

describe('Corporate Orders (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let corporateOrders: CorporateOrdersService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerId: string;
  let accountId: string;
  let membershipId: string;
  let vendorId: string;
  let deptId: string;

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
    corporateOrders = app.get(CorporateOrdersService);

    slug = `corp-orders-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'Corp Orders Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);
    adminToken = signupRes.body.data.accessToken;

    const tenant = await prisma.tenant.findUnique({ where: { slug } });
    tenantId = tenant!.id;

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
    customerId = verifyRes.body.data.user.id;

    const vendor = await prisma.vendor.create({
      data: { tenantId, nameEn: 'Order Vendor', nameAr: 'بائع', slug: `ov-${Date.now()}` },
    });
    vendorId = vendor.id;

    const acctRes = await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Orders Corp',
        billingEmail: 'b@o.com',
        contactPerson: 'A',
        contactEmail: 'a@o.com',
        monthlyBudgetCap: 10000,
        perOrderMaxAmount: 500,
      })
      .expect(201);
    accountId = acctRes.body.data.id;

    const deptRes = await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/departments`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Engineering', code: 'ENG', monthlyBudget: 5000 })
      .expect(201);
    deptId = deptRes.body.data.id;

    const linkRes = await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/members/link`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: customerId, departmentId: deptId, dailySpendingLimit: 200, weeklySpendingLimit: 800, monthlySpendingLimit: 3000 })
      .expect(201);
    membershipId = linkRes.body.data.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('validateCorporateOrder — succeeds for valid order', async () => {
    const result = await corporateOrders.validateCorporateOrder(customerId, accountId, deptId, 100, vendorId);
    expect(result.corporateAccountId).toBe(accountId);
    expect(result.membershipId).toBe(membershipId);
  });

  it('validateCorporateOrder — rejects if user not a member', async () => {
    await expect(
      corporateOrders.validateCorporateOrder('nonexistent-user', accountId, deptId, 100, vendorId),
    ).rejects.toThrow('Not an active member');
  });

  it('validateCorporateOrder — rejects if per-order max exceeded', async () => {
    await expect(
      corporateOrders.validateCorporateOrder(customerId, accountId, deptId, 600, vendorId),
    ).rejects.toThrow('per-order limit');
  });

  it('validateCorporateOrder — rejects if vendor not in ALLOW list', async () => {
    await prisma.corporateVendorRule.create({
      data: { corporateAccountId: accountId, vendorId, ruleType: 'ALLOW' },
    });

    const otherVendor = await prisma.vendor.create({
      data: { tenantId, nameEn: 'Other', nameAr: 'آخر', slug: `other-${Date.now()}` },
    });

    await expect(
      corporateOrders.validateCorporateOrder(customerId, accountId, deptId, 50, otherVendor.id),
    ).rejects.toThrow('not allowed');

    await prisma.corporateVendorRule.deleteMany({ where: { corporateAccountId: accountId } });
  });

  it('recordCorporateSpending — creates tag and spending records', async () => {
    const order = await prisma.order.create({
      data: {
        tenantId, userId: customerId, vendorId, orderNumber: `ORD-CORP-${Date.now()}`,
        subtotal: 100, total: 100, status: 'PENDING',
      },
    });

    await corporateOrders.recordCorporateSpending(order.id, 100, membershipId, accountId, deptId, 'CC-001');

    const tag = await prisma.corporateOrderTag.findUnique({ where: { orderId: order.id } });
    expect(tag).toBeTruthy();
    expect(tag!.costCenter).toBe('CC-001');

    const records = await prisma.corporateSpendingRecord.findMany({ where: { membershipId } });
    expect(records.length).toBe(3);
  });

  it('validateCorporateOrder — rejects if daily limit exceeded', async () => {
    await expect(
      corporateOrders.validateCorporateOrder(customerId, accountId, deptId, 150, vendorId),
    ).rejects.toThrow('daily spending limit exceeded');
  });

  it('reverseCorporateSpending — decrements spending records', async () => {
    const order = await prisma.order.create({
      data: {
        tenantId, userId: customerId, vendorId, orderNumber: `ORD-REV-${Date.now()}`,
        subtotal: 50, total: 50, status: 'PENDING',
      },
    });

    await corporateOrders.recordCorporateSpending(order.id, 50, membershipId, accountId, deptId, undefined);
    await corporateOrders.reverseCorporateSpending(order.id);

    const dailyKey = new Date().toISOString().slice(0, 10);
    const record = await prisma.corporateSpendingRecord.findUnique({
      where: { membershipId_period_periodKey: { membershipId, period: 'DAILY', periodKey: dailyKey } },
    });
    expect(Number(record!.totalSpent)).toBe(100);
  });

  it('validateCorporateOrder — rejects if account suspended', async () => {
    await prisma.corporateAccount.update({ where: { id: accountId }, data: { status: 'SUSPENDED' } });

    await expect(
      corporateOrders.validateCorporateOrder(customerId, accountId, deptId, 50, vendorId),
    ).rejects.toThrow('not active');

    await prisma.corporateAccount.update({ where: { id: accountId }, data: { status: 'ACTIVE' } });
  });

  it('validateCorporateOrder — rejects if monthly budget cap exceeded', async () => {
    await prisma.corporateAccount.update({ where: { id: accountId }, data: { monthlyBudgetCap: 120 } });

    await expect(
      corporateOrders.validateCorporateOrder(customerId, accountId, deptId, 50, vendorId),
    ).rejects.toThrow('budget cap exceeded');

    await prisma.corporateAccount.update({ where: { id: accountId }, data: { monthlyBudgetCap: 10000 } });
  });

  it('validateCorporateOrder — rejects if department budget exceeded', async () => {
    await prisma.corporateDepartment.update({ where: { id: deptId }, data: { monthlyBudget: 120 } });

    await expect(
      corporateOrders.validateCorporateOrder(customerId, accountId, deptId, 50, vendorId),
    ).rejects.toThrow('Department monthly budget exceeded');

    await prisma.corporateDepartment.update({ where: { id: deptId }, data: { monthlyBudget: 5000 } });
  });
});

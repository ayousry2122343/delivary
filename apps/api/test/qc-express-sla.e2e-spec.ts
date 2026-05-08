import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { TenantContextService } from '../src/infrastructure/cls/tenant-context.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('QuickCommerce Express SLA (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantCtx: TenantContextService;

  let slug: string;
  let tenantId: string;
  let adminUserId: string;
  let adminToken: string;
  let vendorId: string;
  let branchId: string;
  let onTimeOrderId: string;
  let lateOrderId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const mockSms = new MockSmsAdapter();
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
    tenantCtx = app.get(TenantContextService);

    // 1. Tenant
    slug = `qc-sla-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'QC SLA Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;
    adminUserId = signupRes.body.data.admin.id;

    // 2. Vendor + branch
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'SLA Test Store', nameAr: 'متجر SLA', type: 'GROCERY' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Main', nameAr: 'الرئيسي', latitude: 30.0444, longitude: 31.2357 })
      .expect(201);
    branchId = branchRes.body.data.id;

    // Set express settings on branch directly via Prisma
    await prisma.vendorBranch.update({
      where: { id: branchId },
      data: { isExpressEnabled: true, expressDeliveryMins: 30 },
    });

    // 3. On-time order: deadline 1 hour from now
    onTimeOrderId = (
      await prisma.order.create({
        data: {
          tenantId,
          orderNumber: `ORD-SLA-1-${Date.now()}`,
          userId: adminUserId,
          vendorId,
          branchId,
          status: 'ACCEPTED',
          subtotal: 100,
          deliveryFee: 15,
          tax: 14,
          total: 129,
          isExpress: true,
          expressSurcharge: 8,
          expressDeadlineAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      })
    ).id;

    // 4. Late order: deadline 10 minutes ago
    lateOrderId = (
      await prisma.order.create({
        data: {
          tenantId,
          orderNumber: `ORD-SLA-2-${Date.now()}`,
          userId: adminUserId,
          vendorId,
          branchId,
          status: 'ACCEPTED',
          subtotal: 80,
          deliveryFee: 15,
          tax: 11.2,
          total: 106.2,
          isExpress: true,
          expressSurcharge: 8,
          expressDeadlineAt: new Date(Date.now() - 10 * 60 * 1000),
        },
      })
    ).id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('setDeadline — sets expressDeadlineAt on order', async () => {
    const { ExpressSlaService } = await import(
      '../src/modules/quick-commerce/services/express-sla.service'
    );
    const slaService = app.get(ExpressSlaService);

    const freshOrder = await prisma.order.create({
      data: {
        tenantId,
        orderNumber: `ORD-SLA-3-${Date.now()}`,
        userId: adminUserId,
        vendorId,
        branchId,
        status: 'ACCEPTED',
        subtotal: 50,
        deliveryFee: 15,
        tax: 7,
        total: 72,
        isExpress: true,
        expressSurcharge: 8,
      },
    });

    await slaService.setDeadline(freshOrder.id);
    const updated = await prisma.order.findUnique({ where: { id: freshOrder.id } });
    expect(updated?.expressDeadlineAt).toBeDefined();
    expect(updated!.expressDeadlineAt!.getTime()).toBeGreaterThan(Date.now());
  });

  it('checkSla — on-time delivery', async () => {
    const { ExpressSlaService } = await import(
      '../src/modules/quick-commerce/services/express-sla.service'
    );
    const slaService = app.get(ExpressSlaService);

    await prisma.order.update({
      where: { id: onTimeOrderId },
      data: { status: 'DELIVERED', deliveredAt: new Date() },
    });

    await slaService.checkSla(onTimeOrderId);
    const order = await prisma.order.findUnique({ where: { id: onTimeOrderId } });
    expect(order?.isExpressOnTime).toBe(true);
  });

  it('checkSla — late delivery', async () => {
    const { ExpressSlaService } = await import(
      '../src/modules/quick-commerce/services/express-sla.service'
    );
    const slaService = app.get(ExpressSlaService);

    await prisma.order.update({
      where: { id: lateOrderId },
      data: { status: 'DELIVERED', deliveredAt: new Date() },
    });

    await slaService.checkSla(lateOrderId);
    const order = await prisma.order.findUnique({ where: { id: lateOrderId } });
    expect(order?.isExpressOnTime).toBe(false);
  });

  it('GET /sla/report — compliance report', async () => {
    const from = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/sla/report?from=${from}&to=${to}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.totalExpress).toBeGreaterThanOrEqual(2);
    expect(res.body.data.onTime).toBeGreaterThanOrEqual(1);
    expect(res.body.data.late).toBeGreaterThanOrEqual(1);
    expect(res.body.data.complianceRate).toBeDefined();
  });

  it('GET /sla/late-orders — paginated late orders', async () => {
    const from = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/sla/late-orders?from=${from}&to=${to}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].lateByMins).toBeGreaterThan(0);
  });
});

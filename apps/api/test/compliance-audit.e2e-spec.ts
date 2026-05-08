import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AuditAction } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Compliance — Audit Logs (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;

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

    slug = `audit-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Audit Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    await prisma.auditLog.createMany({
      data: [
        {
          tenantId,
          entityType: 'Vendor',
          entityId: 'vendor-1',
          action: AuditAction.CREATE,
          performedBy: 'admin-user',
        },
        {
          tenantId,
          entityType: 'Vendor',
          entityId: 'vendor-1',
          action: AuditAction.UPDATE,
          performedBy: 'admin-user',
        },
        {
          tenantId,
          entityType: 'Product',
          entityId: 'product-1',
          action: AuditAction.CREATE,
          performedBy: 'admin-user',
        },
        {
          tenantId,
          entityType: 'Order',
          entityId: 'order-1',
          action: AuditAction.DELETE,
          performedBy: 'other-user',
        },
      ],
    });
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  it('GET /compliance/audit-logs — returns all audit logs for tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(4);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(4);
  });

  it('GET /compliance/audit-logs?entityType=Vendor — filters by entity type', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs?entityType=Vendor')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
    expect(res.body.data.every((l: { entityType: string }) => l.entityType === 'Vendor')).toBe(true);
  });

  it('GET /compliance/audit-logs?action=DELETE — filters by action', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs?action=DELETE')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].action).toBe('DELETE');
  });

  it('GET /compliance/audit-logs?performedBy=other-user — filters by performer', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs?performedBy=other-user')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].performedBy).toBe('other-user');
  });

  it('GET /compliance/audit-logs?page=1&limit=2 — paginates', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs?page=1&limit=2')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(4);
  });

  it('GET /compliance/audit-logs/:entityType/:entityId — entity trail', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs/Vendor/vendor-1')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
    expect(res.body.data[0].action).toBe('CREATE');
    expect(res.body.data[1].action).toBe('UPDATE');
  });

  it('GET /compliance/audit-logs — 401 without auth', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/compliance/audit-logs')
      .set('X-Tenant-Slug', slug)
      .expect(401);
  });
});

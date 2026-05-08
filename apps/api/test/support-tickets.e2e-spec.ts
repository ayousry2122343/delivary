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

describe('Support Tickets (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let customerId: string;
  let agentToken: string;
  let agentId: string;
  let vendorOwnerToken: string;
  let vendorId: string;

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

    // 1. Create tenant + admin via SaaS signup
    slug = `tickets-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Tickets Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create customer
    const customerUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        email: `cust+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Test Customer',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    customerId = customerUser.id;
    customerToken = await jwtService.signAccessToken({
      sub: customerUser.id,
      tenantId,
      role: UserRole.CUSTOMER,
      clientApp: 'customer-mobile',
    });

    // 3. Create support agent
    const agentUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.SUPPORT_AGENT,
        email: `agent+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Support Agent',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    agentId = agentUser.id;
    agentToken = await jwtService.signAccessToken({
      sub: agentUser.id,
      tenantId,
      role: UserRole.SUPPORT_AGENT,
      clientApp: 'admin-web',
    });

    // 4. Create vendor owner + vendor
    const voUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.VENDOR_OWNER,
        email: `vo+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Vendor Owner',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    const vendor = await prisma.vendor.create({
      data: {
        tenantId,
        nameEn: 'Test Vendor',
        nameAr: 'مطعم تجريبي',
        slug: `v-${slug}`,
        ownerId: voUser.id,
      },
    });
    vendorId = vendor.id;
    vendorOwnerToken = await jwtService.signAccessToken({
      sub: voUser.id,
      tenantId,
      role: UserRole.VENDOR_OWNER,
      clientApp: 'admin-web',
    });
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.ticketMessage.deleteMany({
        where: { ticket: { tenantId } },
      });
      await prisma.supportTicket.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  // ── Create Ticket ──

  let ticketId: string;

  it('POST /support/tickets — customer creates ticket → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'My order is late',
        description: 'I placed an order 2 hours ago and it has not arrived yet.',
        category: 'ORDER_ISSUE',
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      ticketNumber: 'TKT-00001',
      status: 'OPEN',
      priority: 'MEDIUM',
      category: 'ORDER_ISSUE',
      createdById: customerId,
    });

    ticketId = res.body.data.id;
  });

  it('POST /support/tickets — missing subject → 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        description: 'No subject provided in this ticket request body.',
        category: 'OTHER',
      })
      .expect(400);
  });

  it('POST /support/tickets — vendor-linked ticket → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'Vendor issue with my food',
        description: 'The food I received was cold and not as described.',
        category: 'ORDER_ISSUE',
        vendorId,
      })
      .expect(201);

    expect(res.body.data.vendorId).toBe(vendorId);
  });

  // ── List Tickets ──

  it('GET /support/tickets — customer sees only own tickets → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(2);
    expect(res.body.meta.total).toBe(2);
  });

  it('GET /support/tickets — admin sees all tickets → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
  });

  it('GET /support/tickets — vendor owner sees vendor-related tickets → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${vendorOwnerToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].vendorId).toBe(vendorId);
  });

  it('GET /support/tickets?status=OPEN — filter by status → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/support/tickets?status=OPEN')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.every((t: { status: string }) => t.status === 'OPEN')).toBe(true);
  });

  // ── Get Ticket Detail ──

  it('GET /support/tickets/:id — customer gets own ticket → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(ticketId);
  });

  it('GET /support/tickets/:id — agent gets ticket → 200', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);
  });

  // ── Assign Ticket ──

  it('PATCH /support/tickets/:id/assign — agent assigns to self → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/assign`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ assignedToId: agentId })
      .expect(200);

    expect(res.body.data.status).toBe('IN_PROGRESS');
    expect(res.body.data.assignedToId).toBe(agentId);
  });

  it('PATCH /support/tickets/:id/assign — customer cannot assign → 403', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/assign`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ assignedToId: agentId })
      .expect(403);
  });

  // ── Escalate Ticket ──

  it('PATCH /support/tickets/:id/escalate — agent escalates → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/escalate`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('ESCALATED');
    expect(res.body.data.escalatedAt).not.toBeNull();
  });

  // ── Resolve Ticket ──

  it('PATCH /support/tickets/:id/resolve — admin resolves escalated ticket → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/resolve`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('RESOLVED');
    expect(res.body.data.resolvedAt).not.toBeNull();
  });

  // ── Close Ticket ──

  it('PATCH /support/tickets/:id/close — creator closes resolved ticket → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/close`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.status).toBe('CLOSED');
    expect(res.body.data.closedAt).not.toBeNull();
  });

  // ── Invalid Transitions ──

  it('PATCH /support/tickets/:id/resolve — resolve closed ticket → 400', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/resolve`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  // ── Priority Update ──

  let openTicketId: string;

  it('POST /support/tickets — create another for priority test → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'Priority test ticket here',
        description: 'This ticket will be used to test priority update.',
        category: 'APP_BUG',
        priority: 'LOW',
      })
      .expect(201);

    openTicketId = res.body.data.id;
    expect(res.body.data.priority).toBe('LOW');
  });

  it('PATCH /support/tickets/:id/priority — agent updates priority → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${openTicketId}/priority`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ priority: 'HIGH' })
      .expect(200);

    expect(res.body.data.priority).toBe('HIGH');
  });

  // ── Auth ──

  it('POST /support/tickets — 401 without auth', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .send({
        subject: 'Should fail auth check',
        description: 'No auth header provided in this request.',
        category: 'OTHER',
      })
      .expect(401);
  });
});

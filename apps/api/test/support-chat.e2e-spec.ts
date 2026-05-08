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

describe('Support Chat (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let agentToken: string;
  let agentId: string;
  let ticketId: string;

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

    // 1. Create tenant + admin
    slug = `chat-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Chat Test Tenant',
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
        fullName: 'Chat Customer',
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

    // 3. Create support agent
    const agentUser = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.SUPPORT_AGENT,
        email: `agent+${slug}@test.io`,
        passwordHash: '$2b$10$dummyhashvalue',
        fullName: 'Chat Agent',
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

    // 4. Create a ticket
    const ticketRes = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'Chat test ticket here',
        description: 'This ticket is used to test the chat message flow.',
        category: 'ACCOUNT_ISSUE',
      })
      .expect(201);

    ticketId = ticketRes.body.data.id;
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
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  // ── Post Messages ──

  it('POST /support/tickets/:id/messages — customer posts message → 201', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Hello, I need help with my account.' })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      body: 'Hello, I need help with my account.',
      isInternal: false,
      ticketId,
    });
  });

  it('POST /support/tickets/:id/messages — agent posts + auto-transition to IN_PROGRESS → 201', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ body: 'Hi! I am looking into your issue now.' })
      .expect(201);

    expect(res.body.data.isInternal).toBe(false);

    // Verify ticket auto-transitioned to IN_PROGRESS
    const ticketRes = await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);

    expect(ticketRes.body.data.status).toBe('IN_PROGRESS');
  });

  // ── Internal Notes ──

  it('POST /support/tickets/:id/messages — agent posts internal note → 201', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ body: 'Internal: checking billing system.', isInternal: true })
      .expect(201);

    expect(res.body.data.isInternal).toBe(true);
  });

  it('POST /support/tickets/:id/messages — customer cannot post internal note → 403', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Trying internal', isInternal: true })
      .expect(403);
  });

  // ── List Messages ──

  it('GET /support/tickets/:id/messages — agent sees all messages including internal → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(3);
    expect(res.body.meta.total).toBe(3);
    expect(res.body.data.some((m: { isInternal: boolean }) => m.isInternal)).toBe(true);
  });

  it('GET /support/tickets/:id/messages — customer does NOT see internal messages → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(2);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data.every((m: { isInternal: boolean }) => !m.isInternal)).toBe(true);
  });

  // ── Closed Ticket ──

  it('POST /support/tickets/:id/messages — cannot post to closed ticket → 400', async () => {
    // Resolve then close the ticket
    await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/resolve`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/support/tickets/${ticketId}/close`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Trying to post after close.' })
      .expect(400);
  });

  // ── Auth ──

  it('GET /support/tickets/:id/messages — 401 without auth', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('X-Tenant-Slug', slug)
      .expect(401);
  });
});

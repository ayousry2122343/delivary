import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { TenantPlanTier, TenantStatus } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

// Avoid throttler interference for the multi-step register/login flows.
process.env.THROTTLER_DISABLED = '1';

const EMAIL_PRIMARY = 'email-test-001@delivary.test';
const EMAIL_SECONDARY = 'email-test-002@delivary.test';
const EMAIL_THIRD = 'email-test-003@delivary.test';
const EMAIL_FOURTH = 'email-test-004@delivary.test';
const ALL_EMAILS = [EMAIL_PRIMARY, EMAIL_SECONDARY, EMAIL_THIRD, EMAIL_FOURTH];

describe('Auth Email (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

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
    await prisma.tenant.upsert({
      where: { slug: 'demo' },
      update: {},
      create: {
        slug: 'demo',
        name: 'Demo Delivery',
        status: TenantStatus.TRIAL,
        planTier: TenantPlanTier.STARTER,
      },
    });
  });

  async function cleanupEmails(): Promise<void> {
    const userIds = (
      await prisma.user.findMany({
        where: { email: { in: ALL_EMAILS } },
        select: { id: true },
      })
    ).map((u) => u.id);
    if (userIds.length > 0) {
      await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
  }

  beforeEach(async () => {
    await cleanupEmails();
  });

  afterAll(async () => {
    await cleanupEmails();
    await app.close();
  });

  it('registers a new user with strong password and returns tokens', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/email/register')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: EMAIL_PRIMARY, password: 'Pass1234', fullName: 'Test User' });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      accessToken: expect.any(String),
      refreshToken: expect.any(String),
      expiresIn: expect.any(Number),
      user: {
        id: expect.any(String),
        role: 'CUSTOMER',
        status: 'ACTIVE',
      },
    });
    expect(res.body.data.accessToken.split('.')).toHaveLength(3);

    const user = await prisma.user.findFirst({ where: { email: EMAIL_PRIMARY } });
    expect(user).not.toBeNull();
    expect(user!.passwordHash).toBeTruthy();
    expect(user!.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(user!.emailVerified).toBe(false);
    expect(user!.fullName).toBe('Test User');
  });

  it('rejects register with too-short password (400 WEAK_PASSWORD)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/email/register')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: EMAIL_PRIMARY, password: 'short1' });

    // class-validator MinLength(8) catches this first → 400 generic.
    expect(res.status).toBe(400);
  });

  it('rejects register with password missing a digit (400 WEAK_PASSWORD)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/email/register')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: EMAIL_PRIMARY, password: 'NoDigitsHere' });

    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('WEAK_PASSWORD');
    expect(res.body.error?.message).toMatch(/digit/i);
  });

  it('rejects duplicate registration with 409 EMAIL_ALREADY_EXISTS', async () => {
    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/email/register')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: EMAIL_SECONDARY, password: 'Pass1234' });
    expect(first.status).toBe(200);

    const second = await request(app.getHttpServer())
      .post('/api/v1/auth/email/register')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: EMAIL_SECONDARY, password: 'Pass1234' });
    expect(second.status).toBe(409);
    expect(second.body.error?.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('logs in with correct credentials → 200 + tokens', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/email/register')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: EMAIL_THIRD, password: 'Pass1234' })
      .expect(200);

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/email/login')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: EMAIL_THIRD, password: 'Pass1234' });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken.split('.')).toHaveLength(3);
    expect(res.body.data.refreshToken.split('.')).toHaveLength(3);
  });

  it('rejects login with wrong password (401 INVALID_CREDENTIALS)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/email/register')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: EMAIL_FOURTH, password: 'Pass1234' })
      .expect(200);

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/email/login')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: EMAIL_FOURTH, password: 'Wrong1234' });
    expect(res.status).toBe(401);
    expect(res.body.error?.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects login for non-existent email with same code (no user enumeration)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/email/login')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: 'never-existed@delivary.test', password: 'Pass1234' });
    expect(res.status).toBe(401);
    expect(res.body.error?.code).toBe('INVALID_CREDENTIALS');
  });

  it('GET /auth/me with the access token from register returns email + emailVerified=false', async () => {
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/email/register')
      .set('X-Client-App', 'customer-mobile')
      .send({ email: EMAIL_PRIMARY, password: 'Pass1234', fullName: 'Hello' })
      .expect(200);
    const accessToken = reg.body.data.accessToken;

    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({
      email: EMAIL_PRIMARY,
      emailVerified: false,
      fullName: 'Hello',
      role: 'CUSTOMER',
    });
  });
});

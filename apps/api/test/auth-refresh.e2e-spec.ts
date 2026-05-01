import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { TenantPlanTier, TenantStatus, UserStatus } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

// Disable the global throttler for this suite — multi-step refresh flows
// would otherwise trip the auth throttler (5/60s).
process.env.THROTTLER_DISABLED = '1';

const PHONE = '+201888300001';

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) {
    throw new Error(`Could not extract OTP code from message body: ${body}`);
  }
  return match[1];
}

describe('Auth Refresh (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SMS_ADAPTER)
      .useValue(mockSms)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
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

  beforeEach(async () => {
    const userIds = (
      await prisma.user.findMany({ where: { phone: PHONE }, select: { id: true } })
    ).map((u) => u.id);
    if (userIds.length > 0) {
      await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.otpChallenge.deleteMany({ where: { identifier: PHONE } });
    mockSms.sentMessages = [];
  });

  afterAll(async () => {
    const userIds = (
      await prisma.user.findMany({ where: { phone: PHONE }, select: { id: true } })
    ).map((u) => u.id);
    if (userIds.length > 0) {
      await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.otpChallenge.deleteMany({ where: { identifier: PHONE } });
    await app.close();
  });

  async function login(): Promise<{
    accessToken: string;
    refreshToken: string;
    userId: string;
  }> {
    const send = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: PHONE });
    expect(send.status).toBe(202);
    const code = extractCode(mockSms.sentMessages[0].body);
    const verify = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: send.body.data.challengeId, code });
    expect(verify.status).toBe(200);
    return {
      accessToken: verify.body.data.accessToken,
      refreshToken: verify.body.data.refreshToken,
      userId: verify.body.data.user.id,
    };
  }

  it('returns 200 with new tokens and rotates the refresh token', async () => {
    const { refreshToken } = await login();

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Client-App', 'customer-mobile')
      .send({ refreshToken });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      accessToken: expect.any(String),
      refreshToken: expect.any(String),
      expiresIn: expect.any(Number),
    });
    expect(res.body.data.refreshToken).not.toBe(refreshToken);
  });

  it('rejects re-use of the original refresh token (replay) with 401', async () => {
    const { refreshToken } = await login();

    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Client-App', 'customer-mobile')
      .send({ refreshToken });
    expect(first.status).toBe(200);

    const replay = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Client-App', 'customer-mobile')
      .send({ refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.error?.code).toBe('REFRESH_TOKEN_INVALID');
  });

  it('rejects refresh when X-Client-App does not match the bound app', async () => {
    const { refreshToken } = await login();

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Client-App', 'driver-mobile')
      .send({ refreshToken });
    expect(res.status).toBe(401);
    expect(res.body.error?.code).toBe('CLIENT_APP_MISMATCH');
  });

  it('rejects garbage refresh token with 401', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Client-App', 'customer-mobile')
      .send({ refreshToken: 'not-a-jwt' });
    expect(res.status).toBe(401);
  });

  it('rejects refresh after user is suspended with USER_INACTIVE', async () => {
    const { refreshToken, userId } = await login();
    await prisma.user.update({
      where: { id: userId },
      data: { status: UserStatus.SUSPENDED },
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Client-App', 'customer-mobile')
      .send({ refreshToken });
    expect(res.status).toBe(401);
    expect(res.body.error?.code).toBe('USER_INACTIVE');
  });
});

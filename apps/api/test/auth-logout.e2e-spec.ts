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

process.env.THROTTLER_DISABLED = '1';

const PHONE = '+201888400001';

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) {
    throw new Error(`Could not extract OTP code from message body: ${body}`);
  }
  return match[1];
}

describe('Auth Logout (e2e)', () => {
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
  }> {
    const send = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: PHONE });
    expect(send.status).toBe(202);
    const code = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const verify = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: send.body.data.challengeId, code });
    expect(verify.status).toBe(200);
    return {
      accessToken: verify.body.data.accessToken,
      refreshToken: verify.body.data.refreshToken,
    };
  }

  it('revokes the supplied refresh token, blocking further refresh', async () => {
    const { accessToken, refreshToken } = await login();

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Client-App', 'customer-mobile')
      .send({ refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.data.revokedCount).toBe(1);

    // Refresh attempt with the revoked token should now fail.
    const refresh = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Client-App', 'customer-mobile')
      .send({ refreshToken });
    expect(refresh.status).toBe(401);
  });

  it('with ?all=true revokes every active refresh token for the user', async () => {
    const session1 = await login();
    // Wait one rate-limit window OR delete recent challenges so we can issue another OTP.
    await prisma.otpChallenge.deleteMany({ where: { identifier: PHONE } });
    const session2 = await login();

    expect(session1.refreshToken).not.toBe(session2.refreshToken);

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/logout?all=true')
      .set('Authorization', `Bearer ${session2.accessToken}`)
      .set('X-Client-App', 'customer-mobile')
      .send({ refreshToken: session2.refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.data.revokedCount).toBeGreaterThanOrEqual(2);

    for (const t of [session1.refreshToken, session2.refreshToken]) {
      const r = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('X-Client-App', 'customer-mobile')
        .send({ refreshToken: t });
      expect(r.status).toBe(401);
    }
  });

  it('returns 401 when called without an access token', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .send({ refreshToken: 'whatever' });
    expect(res.status).toBe(401);
  });

  it('is idempotent — logging out twice returns 200 with revokedCount=0 the second time', async () => {
    const { accessToken, refreshToken } = await login();

    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Client-App', 'customer-mobile')
      .send({ refreshToken });
    expect(first.status).toBe(200);
    expect(first.body.data.revokedCount).toBe(1);

    const second = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Client-App', 'customer-mobile')
      .send({ refreshToken });
    expect(second.status).toBe(200);
    expect(second.body.data.revokedCount).toBe(0);
  });
});

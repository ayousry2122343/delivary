import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { TenantPlanTier, TenantStatus } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

const PHONE = '+201234999000';

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) {
    throw new Error(`Could not extract OTP code from message body: ${body}`);
  }
  return match[1];
}

describe('Auth Phone Verify OTP (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= 'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??= 'change_me_too_at_least_64_chars_long_random_string_for_security';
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
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    // Ensure demo tenant exists for fallback tenant context.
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
    // Clean only what this suite owns to avoid trampling parallel test files.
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

  async function sendAndCapture(): Promise<{ challengeId: string; code: string }> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Client-App', 'customer-mobile')
      .send({ phone: PHONE });
    expect(res.status).toBe(202);
    const code = extractCode(mockSms.sentMessages[0].body);
    return { challengeId: res.body.data.challengeId, code };
  }

  it('returns 200 with tokens and user on correct code', async () => {
    const { challengeId, code } = await sendAndCapture();

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId, code });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      accessToken: expect.any(String),
      refreshToken: expect.any(String),
      expiresIn: expect.any(Number),
      user: {
        id: expect.any(String),
        phone: PHONE,
        role: 'CUSTOMER',
        status: 'ACTIVE',
      },
    });
    // JWT shape: 3 segments separated by dots.
    expect(res.body.data.accessToken.split('.')).toHaveLength(3);
    expect(res.body.data.refreshToken.split('.')).toHaveLength(3);

    const user = await prisma.user.findFirst({ where: { phone: PHONE } });
    expect(user).not.toBeNull();
    expect(user!.phoneVerified).toBe(true);

    const refreshTokens = await prisma.refreshToken.findMany({ where: { userId: user!.id } });
    expect(refreshTokens).toHaveLength(1);
    expect(refreshTokens[0].tokenHash).toBeTruthy();
  });

  it('returns 400 on wrong code', async () => {
    const { challengeId } = await sendAndCapture();

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .send({ challengeId, code: '000000' });

    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('OTP_INVALID');
  });

  it('returns 410 when challenge has expired', async () => {
    const { challengeId, code } = await sendAndCapture();
    await prisma.otpChallenge.update({
      where: { id: challengeId },
      data: { expiresAt: new Date(0) },
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .send({ challengeId, code });

    expect(res.status).toBe(410);
    expect(res.body.error?.code).toBe('OTP_EXPIRED');
  });
});

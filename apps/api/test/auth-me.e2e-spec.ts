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

const PHONE_A = '+201888730001';
const PHONE_B = '+201888730002';

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) {
    throw new Error(`Could not extract OTP code from message body: ${body}`);
  }
  return match[1];
}

describe('Auth Me (e2e)', () => {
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

  async function cleanup(phone: string): Promise<void> {
    const userIds = (
      await prisma.user.findMany({ where: { phone }, select: { id: true } })
    ).map((u) => u.id);
    if (userIds.length > 0) {
      await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.otpChallenge.deleteMany({ where: { identifier: phone } });
  }

  beforeEach(async () => {
    await cleanup(PHONE_A);
    await cleanup(PHONE_B);
    mockSms.sentMessages = [];
  });

  afterAll(async () => {
    await cleanup(PHONE_A);
    await cleanup(PHONE_B);
    await app.close();
  });

  async function loginUser(phone: string): Promise<{ accessToken: string; refreshToken: string }> {
    const send = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Client-App', 'customer-mobile')
      .send({ phone });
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

  it('GET /auth/me returns the current user profile', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    const me = res.body.data;
    expect(me.id).toBeTruthy();
    expect(me.phone).toBe(PHONE_A);
    expect(me.phoneVerified).toBe(true);
    expect(me.role).toBe('CUSTOMER');
    expect(me.locale).toBe('ar');
    expect(me.status).toBe('ACTIVE');
  });

  it('PATCH /auth/me updates fullName and persists', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const patch = await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ fullName: 'Ahmed Yousry' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.fullName).toBe('Ahmed Yousry');

    const get = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(get.status).toBe(200);
    expect(get.body.data.fullName).toBe('Ahmed Yousry');
  });

  it('PATCH /auth/me with email sets email and resets emailVerified to false', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    // Pre-set emailVerified=true to ensure PATCH resets it.
    await prisma.user.updateMany({
      where: { phone: PHONE_A },
      data: { emailVerified: true, email: 'old@example.com' },
    });

    const patch = await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: 'ahmed@example.com' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.email).toBe('ahmed@example.com');
    expect(patch.body.data.emailVerified).toBe(false);
  });

  it('PATCH /auth/me with locale=en updates locale', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const patch = await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ locale: 'en' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.locale).toBe('en');
  });

  it('GET /auth/me without Authorization header returns 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });

  it('PATCH /auth/me with invalid email returns 400', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const res = await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
  });

  it('PATCH /auth/me with invalid locale returns 400', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const res = await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ locale: 'fr' });
    expect(res.status).toBe(400);
  });
});

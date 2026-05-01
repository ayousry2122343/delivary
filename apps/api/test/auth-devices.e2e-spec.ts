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

const PHONE_A = '+201888740001';
const PHONE_B = '+201888740002';

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) {
    throw new Error(`Could not extract OTP code from message body: ${body}`);
  }
  return match[1];
}

describe('Auth Devices (e2e)', () => {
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
      await prisma.deviceToken.deleteMany({ where: { userId: { in: userIds } } });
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

  it('POST /auth/devices registers a new device', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        platform: 'ANDROID',
        pushToken: 'fcm-token-1',
        deviceId: 'dev-123',
        appVersion: '1.0.0',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.id).toBeTruthy();
    expect(res.body.data.platform).toBe('ANDROID');
    expect(res.body.data.deviceId).toBe('dev-123');
    expect(res.body.data.appVersion).toBe('1.0.0');
  });

  it('POST /auth/devices with same pushToken is idempotent (returns same id)', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'ANDROID', pushToken: 'fcm-token-1' });
    expect(first.status).toBe(201);

    const second = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'ANDROID', pushToken: 'fcm-token-1' });
    expect(second.status).toBe(201);
    expect(second.body.data.id).toBe(first.body.data.id);
  });

  it('POST /auth/devices with same pushToken but different deviceId updates deviceId', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'ANDROID', pushToken: 'fcm-token-1', deviceId: 'old-dev' });
    expect(first.status).toBe(201);

    const second = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'ANDROID', pushToken: 'fcm-token-1', deviceId: 'new-dev' });
    expect(second.status).toBe(201);
    expect(second.body.data.id).toBe(first.body.data.id);
    expect(second.body.data.deviceId).toBe('new-dev');
  });

  it('GET /auth/devices returns all registered devices', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'ANDROID', pushToken: 'fcm-token-1' });

    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].platform).toBe('ANDROID');
  });

  it('POST a second device, then GET shows two devices', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'ANDROID', pushToken: 'fcm-token-1' });

    const second = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'IOS', pushToken: 'fcm-token-2' });
    expect(second.status).toBe(201);

    const list = await request(app.getHttpServer())
      .get('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(2);
  });

  it('DELETE /auth/devices/:id removes the device', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const reg1 = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'ANDROID', pushToken: 'fcm-token-1' });
    await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'IOS', pushToken: 'fcm-token-2' });

    const del = await request(app.getHttpServer())
      .delete(`/api/v1/auth/devices/${reg1.body.data.id}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(del.status).toBe(204);

    const list = await request(app.getHttpServer())
      .get('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(1);
    expect(list.body.data[0].id).not.toBe(reg1.body.data.id);
  });

  it("DELETE another user's device id does not delete it (ownership-scoped)", async () => {
    // Register device as user B first.
    const sessionB = await loginUser(PHONE_B);
    const regB = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${sessionB.accessToken}`)
      .send({ platform: 'ANDROID', pushToken: 'fcm-user-b' });
    expect(regB.status).toBe(201);
    const deviceBId = regB.body.data.id;

    // Login as user A and try to delete user B's device.
    const sessionA = await loginUser(PHONE_A);
    const del = await request(app.getHttpServer())
      .delete(`/api/v1/auth/devices/${deviceBId}`)
      .set('Authorization', `Bearer ${sessionA.accessToken}`);
    expect(del.status).toBe(204);

    // User B's device should still exist.
    const stillThere = await prisma.deviceToken.findUnique({ where: { id: deviceBId } });
    expect(stillThere).not.toBeNull();
  });

  it('POST /auth/devices without auth returns 401', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .send({ platform: 'ANDROID', pushToken: 'fcm-token-1' });
    expect(res.status).toBe(401);
  });

  it('POST /auth/devices with invalid platform returns 400', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'WINDOWS', pushToken: 'fcm-token-1' });
    expect(res.status).toBe(400);
  });

  it('POST /auth/devices without pushToken returns 400', async () => {
    const { accessToken } = await loginUser(PHONE_A);

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ platform: 'ANDROID' });
    expect(res.status).toBe(400);
  });
});

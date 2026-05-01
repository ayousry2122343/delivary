import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

describe('Auth Phone Send OTP (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  beforeAll(async () => {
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
  });

  beforeEach(async () => {
    await prisma.otpChallenge.deleteMany();
    mockSms.sentMessages = [];
  });

  afterAll(async () => {
    await prisma.otpChallenge.deleteMany();
    await app.close();
  });

  it('returns 202 with challengeId and expiresAt for a valid phone', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .send({ phone: '+201234567890' });

    expect(res.status).toBe(202);
    expect(res.body.data).toMatchObject({
      challengeId: expect.any(String),
      expiresAt: expect.any(String),
    });
    expect(mockSms.sentMessages).toHaveLength(1);
    expect(mockSms.sentMessages[0].to).toBe('+201234567890');
    expect(mockSms.sentMessages[0].body).toMatch(/code is \d{6}/);
  });

  it('returns 400 when phone is missing', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .send({});
    expect(res.status).toBe(400);
  });

  it('returns 429 when the same phone is requested twice within 60 seconds', async () => {
    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .send({ phone: '+201234567891' });
    expect(first.status).toBe(202);

    const second = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .send({ phone: '+201234567891' });
    expect(second.status).toBe(429);
    expect(second.body.error?.code).toBe('OTP_TOO_MANY_REQUESTS');
  });
});

import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Geography Countries (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/geography/countries → 200 returns list of seeded countries', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/geography/countries');
    expect(res.status).toBe(200);
    const items = res.body.data;
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBeGreaterThanOrEqual(3);

    const codes = items.map((c: { code: string }) => c.code);
    expect(codes).toContain('EG');
    expect(codes).toContain('SA');
    expect(codes).toContain('AE');

    for (const c of items) {
      expect(c).toMatchObject({
        id: expect.any(String),
        code: expect.any(String),
        nameEn: expect.any(String),
        nameAr: expect.any(String),
        currency: expect.any(String),
        phonePrefix: expect.any(String),
        isActive: true,
      });
    }
  });

  it('GET /api/v1/geography/countries requires no auth (public endpoint)', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/geography/countries')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(200);
  });
});

import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('SaaS Plans (e2e)', () => {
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

  it('GET /saas/plans → 200 returns 4 plans (Starter/Growth/Pro/Enterprise) sorted by price', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/saas/plans');
    expect(res.status).toBe(200);
    const plans = res.body.data;
    expect(Array.isArray(plans)).toBe(true);
    expect(plans.length).toBeGreaterThanOrEqual(4);

    const tiers = plans.map((p: { tier: string }) => p.tier);
    expect(tiers).toContain('STARTER');
    expect(tiers).toContain('GROWTH');
    expect(tiers).toContain('PRO');
    expect(tiers).toContain('ENTERPRISE');

    // Each plan has the expected fields
    for (const plan of plans) {
      expect(plan).toMatchObject({
        id: expect.any(String),
        tier: expect.any(String),
        name: expect.any(String),
        monthlyPriceUsd: expect.anything(),
        commissionPercent: expect.anything(),
        maxVendors: expect.any(Number),
        maxDrivers: expect.any(Number),
        maxOrdersPerMonth: expect.any(Number),
        maxAdminUsers: expect.any(Number),
        features: expect.any(Object),
        isActive: true,
      });
    }

    // Sorted ascending by monthlyPriceUsd (Decimal arrives as string).
    const prices = plans.map((p: { monthlyPriceUsd: string | number }) =>
      Number(p.monthlyPriceUsd),
    );
    const sorted = [...prices].sort((a, b) => a - b);
    expect(prices).toEqual(sorted);
  });

  it('GET /saas/plans requires no auth (public endpoint)', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/saas/plans')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(200);
  });
});

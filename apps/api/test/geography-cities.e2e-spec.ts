import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

const TEST_CITY_PREFIX = 'E2EC-';

describe('Geography Cities (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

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

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.city.deleteMany({ where: { code: { startsWith: TEST_CITY_PREFIX } } });
    await app.close();
  });

  beforeEach(async () => {
    await prisma.city.deleteMany({ where: { code: { startsWith: TEST_CITY_PREFIX } } });
  });

  it('GET /geography/countries/EG/cities → returns the seeded cities for that country', async () => {
    const eg = await prisma.country.findUniqueOrThrow({ where: { code: 'EG' } });
    await prisma.city.create({
      data: {
        countryId: eg.id,
        code: `${TEST_CITY_PREFIX}CAI`,
        nameEn: 'Cairo',
        nameAr: 'القاهرة',
        centerLat: 30.0444,
        centerLng: 31.2357,
      },
    });
    await prisma.city.create({
      data: {
        countryId: eg.id,
        code: `${TEST_CITY_PREFIX}ALX`,
        nameEn: 'Alexandria',
        nameAr: 'الإسكندرية',
        centerLat: 31.2001,
        centerLng: 29.9187,
      },
    });

    const res = await request(app.getHttpServer()).get('/api/v1/geography/countries/EG/cities');
    expect(res.status).toBe(200);
    const cities = res.body.data as Array<{ code: string; countryCode: string }>;
    const codes = cities.map((c) => c.code);
    expect(codes).toContain(`${TEST_CITY_PREFIX}CAI`);
    expect(codes).toContain(`${TEST_CITY_PREFIX}ALX`);
    for (const c of cities) expect(c.countryCode).toBe('EG');
  });

  it('GET /geography/countries/XX/cities → 200 with empty array for unknown country', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/geography/countries/XX/cities');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it('GET /geography/countries/eg/cities lowercase still works', async () => {
    const eg = await prisma.country.findUniqueOrThrow({ where: { code: 'EG' } });
    await prisma.city.create({
      data: {
        countryId: eg.id,
        code: `${TEST_CITY_PREFIX}LOW`,
        nameEn: 'LowerCase',
        nameAr: 'صغير',
        centerLat: 30,
        centerLng: 31,
      },
    });

    const res = await request(app.getHttpServer()).get('/api/v1/geography/countries/eg/cities');
    expect(res.status).toBe(200);
    const codes = (res.body.data as Array<{ code: string }>).map((c) => c.code);
    expect(codes).toContain(`${TEST_CITY_PREFIX}LOW`);
  });
});

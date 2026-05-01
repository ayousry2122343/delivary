import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { DeliveryZonesService } from '../src/modules/geography/services/delivery-zones.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

const TEST_PREFIX = 'GZC-';

describe('Geography Zone Check (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let zones: DeliveryZonesService;
  let testCityId: string;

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
    zones = app.get(DeliveryZonesService);

    const eg = await prisma.country.findUniqueOrThrow({ where: { code: 'EG' } });
    const city = await prisma.city.create({
      data: {
        countryId: eg.id,
        code: `${TEST_PREFIX}CAI`,
        nameEn: 'GZC Cairo',
        nameAr: 'القاهرة',
        centerLat: 30.05,
        centerLng: 31.05,
      },
    });
    testCityId = city.id;

    // Square zone covering (lng,lat) (31.0..31.1) × (30.0..30.1)
    await zones.create({
      cityId: testCityId,
      code: `${TEST_PREFIX}SQ`,
      nameEn: 'Square Zone',
      nameAr: 'مربع',
      baseDeliveryFee: 25,
      minOrderValue: 50,
      polygon: {
        type: 'Polygon',
        coordinates: [
          [
            [31.0, 30.0],
            [31.1, 30.0],
            [31.1, 30.1],
            [31.0, 30.1],
            [31.0, 30.0],
          ],
        ],
      },
    });
  });

  afterAll(async () => {
    await prisma.deliveryZone.deleteMany({ where: { cityId: testCityId } });
    await prisma.city.delete({ where: { id: testCityId } }).catch(() => undefined);
    await app.close();
  });

  it('GET /geography/zones/check?lat=30.05&lng=31.05 → 200 inZone=true', async () => {
    const res = await request(app.getHttpServer()).get(
      '/api/v1/geography/zones/check?lat=30.05&lng=31.05',
    );
    expect(res.status).toBe(200);
    expect(res.body.data.inZone).toBe(true);
    expect(res.body.data.zone).not.toBeNull();
    expect(res.body.data.zone.code).toBe(`${TEST_PREFIX}SQ`);
    expect(res.body.data.zone.cityCode).toBe(`${TEST_PREFIX}CAI`);
    expect(res.body.data.zone.countryCode).toBe('EG');
  });

  it('GET /geography/zones/check?lat=40&lng=70 (outside zone) → inZone=false', async () => {
    const res = await request(app.getHttpServer()).get(
      '/api/v1/geography/zones/check?lat=40.0&lng=70.0',
    );
    expect(res.status).toBe(200);
    expect(res.body.data.inZone).toBe(false);
    expect(res.body.data.zone).toBeNull();
  });

  it('GET /geography/zones/check with lat=999 → 400', async () => {
    const res = await request(app.getHttpServer()).get(
      '/api/v1/geography/zones/check?lat=999&lng=0',
    );
    expect(res.status).toBe(400);
  });

  it('GET /geography/zones/check with missing lat → 400', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/geography/zones/check?lng=31.0');
    expect(res.status).toBe(400);
  });

  it('GET /geography/zones/check is public (no auth needed)', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/geography/zones/check?lat=30.05&lng=31.05')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(200);
  });
});

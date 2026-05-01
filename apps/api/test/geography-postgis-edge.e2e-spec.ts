import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { DeliveryZonesService } from '../src/modules/geography/services/delivery-zones.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

const TEST_PREFIX = 'EDGE-';

describe('Geography PostGIS Edge Cases (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let zones: DeliveryZonesService;
  let cityId: string;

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
        nameEn: 'Edge Cairo',
        nameAr: 'القاهرة',
        centerLat: 30.05,
        centerLng: 31.05,
      },
    });
    cityId = city.id;
  });

  afterAll(async () => {
    await prisma.deliveryZone.deleteMany({ where: { cityId } });
    await prisma.city.delete({ where: { id: cityId } }).catch(() => undefined);
    await zones.invalidateZoneCache();
    await app.close();
  });

  beforeEach(async () => {
    await prisma.deliveryZone.deleteMany({ where: { cityId } });
    await zones.invalidateZoneCache();
  });

  it('point exactly on polygon edge → null (ST_Contains excludes boundary)', async () => {
    await zones.create({
      cityId,
      code: `${TEST_PREFIX}edge-test-1`,
      nameEn: 'EdgeTest',
      nameAr: 'حافة',
      baseDeliveryFee: 10,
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

    // Point on the bottom edge (y=30.0).
    const onEdge = await zones.findContainingZone(30.0, 31.05);
    expect(onEdge).toBeNull();
  });

  it('point exactly on polygon vertex → null', async () => {
    await zones.create({
      cityId,
      code: `${TEST_PREFIX}edge-test-2`,
      nameEn: 'VertexTest',
      nameAr: 'ع',
      baseDeliveryFee: 10,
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

    const onVertex = await zones.findContainingZone(30.0, 31.0);
    expect(onVertex).toBeNull();
  });

  it('point inside a hole → null (polygon with cutout)', async () => {
    // Outer ring covers (31.0..31.2, 30.0..30.2). Hole at (31.08..31.12, 30.08..30.12).
    await zones.create({
      cityId,
      code: `${TEST_PREFIX}edge-test-3`,
      nameEn: 'WithHole',
      nameAr: 'ث',
      baseDeliveryFee: 10,
      polygon: {
        type: 'Polygon',
        coordinates: [
          [
            [31.0, 30.0],
            [31.2, 30.0],
            [31.2, 30.2],
            [31.0, 30.2],
            [31.0, 30.0],
          ],
          [
            [31.08, 30.08],
            [31.12, 30.08],
            [31.12, 30.12],
            [31.08, 30.12],
            [31.08, 30.08],
          ],
        ],
      },
    });
    // Inside the hole
    const inHole = await zones.findContainingZone(30.1, 31.1);
    expect(inHole).toBeNull();
    // Inside the outer ring but outside the hole
    const inOuter = await zones.findContainingZone(30.05, 31.05);
    expect(inOuter).not.toBeNull();
  });

  it('multiple overlapping zones → returns one (non-deterministic by design)', async () => {
    await zones.create({
      cityId,
      code: `${TEST_PREFIX}edge-test-4a`,
      nameEn: 'A',
      nameAr: 'أ',
      baseDeliveryFee: 10,
      polygon: {
        type: 'Polygon',
        coordinates: [
          [
            [31.0, 30.0],
            [31.2, 30.0],
            [31.2, 30.2],
            [31.0, 30.2],
            [31.0, 30.0],
          ],
        ],
      },
    });
    await zones.create({
      cityId,
      code: `${TEST_PREFIX}edge-test-4b`,
      nameEn: 'B',
      nameAr: 'ب',
      baseDeliveryFee: 20,
      polygon: {
        type: 'Polygon',
        coordinates: [
          [
            [31.05, 30.05],
            [31.15, 30.05],
            [31.15, 30.15],
            [31.05, 30.15],
            [31.05, 30.05],
          ],
        ],
      },
    });

    const result = await zones.findContainingZone(30.1, 31.1);
    expect(result).not.toBeNull();
    expect([
      `${TEST_PREFIX}edge-test-4a`,
      `${TEST_PREFIX}edge-test-4b`,
    ]).toContain(result?.code);
  });

  it('empty zone list → returns null cleanly', async () => {
    const result = await zones.findContainingZone(15, 15);
    expect(result).toBeNull();
  });

  // NOTE: Anti-meridian (polygons crossing ±180°) is documented as out of scope.
});

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import { DeliveryZonesService } from './delivery-zones.service';

const TEST_PREFIX = 'UNT-';

function squarePolygon(cx: number, cy: number, d = 0.05) {
  return {
    type: 'Polygon' as const,
    coordinates: [
      [
        [cx - d, cy - d],
        [cx + d, cy - d],
        [cx + d, cy + d],
        [cx - d, cy + d],
        [cx - d, cy - d],
      ],
    ],
  };
}

describe('DeliveryZonesService', () => {
  let prisma: PrismaService;
  let redis: RedisService;
  let service: DeliveryZonesService;
  let testCityId: string;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.onModuleInit();
    redis = new RedisService();
    await redis.onModuleInit();
    service = new DeliveryZonesService(prisma, redis);

    const eg = await prisma.country.findUniqueOrThrow({ where: { code: 'EG' } });
    const city = await prisma.city.upsert({
      where: { countryId_code: { countryId: eg.id, code: `${TEST_PREFIX}CAI` } },
      update: {},
      create: {
        countryId: eg.id,
        code: `${TEST_PREFIX}CAI`,
        nameEn: 'Test Cairo',
        nameAr: 'اختبار',
        centerLat: 30.0444,
        centerLng: 31.2357,
      },
    });
    testCityId = city.id;
  });

  afterAll(async () => {
    await prisma.deliveryZone.deleteMany({ where: { cityId: testCityId } });
    await prisma.city.delete({ where: { id: testCityId } });
    await service.invalidateZoneCache();
    await redis.onModuleDestroy();
    await prisma.onModuleDestroy();
  });

  beforeEach(async () => {
    await prisma.deliveryZone.deleteMany({ where: { cityId: testCityId } });
    await service.invalidateZoneCache();
  });

  describe('validatePolygon', () => {
    it('accepts a valid polygon', () => {
      expect(() => service.validatePolygon(squarePolygon(31.2, 30.0))).not.toThrow();
    });

    it('rejects non-Polygon type', () => {
      expect(() =>
        service.validatePolygon({
          type: 'NotPolygon' as 'Polygon',
          coordinates: [],
        }),
      ).toThrow(BadRequestException);
    });

    it('rejects unclosed ring', () => {
      expect(() =>
        service.validatePolygon({
          type: 'Polygon',
          coordinates: [
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
          ],
        }),
      ).toThrow(BadRequestException);
    });

    it('rejects ring with fewer than 4 points', () => {
      expect(() =>
        service.validatePolygon({
          type: 'Polygon',
          coordinates: [
            [
              [0, 0],
              [1, 0],
              [0, 0],
            ],
          ],
        }),
      ).toThrow(BadRequestException);
    });

    it('rejects invalid latitude', () => {
      expect(() =>
        service.validatePolygon({
          type: 'Polygon',
          coordinates: [
            [
              [0, 91],
              [1, 91],
              [1, 92],
              [0, 91],
            ],
          ],
        }),
      ).toThrow(BadRequestException);
    });

    it('rejects invalid longitude', () => {
      expect(() =>
        service.validatePolygon({
          type: 'Polygon',
          coordinates: [
            [
              [-181, 0],
              [-180, 0],
              [-180, 1],
              [-181, 1],
              [-181, 0],
            ],
          ],
        }),
      ).toThrow(BadRequestException);
    });
  });

  describe('CRUD', () => {
    it('create inserts a zone with polygon and returns it', async () => {
      const result = await service.create({
        cityId: testCityId,
        code: 'Z-CREATE',
        nameEn: 'Create',
        nameAr: 'إنشاء',
        baseDeliveryFee: 25,
        polygon: squarePolygon(31.2357, 30.0444),
      });

      expect(result.code).toBe('Z-CREATE');
      expect(result.cityId).toBe(testCityId);
      expect(result.cityCode).toBe(`${TEST_PREFIX}CAI`);
      expect(result.countryCode).toBe('EG');
      expect(result.baseDeliveryFee).toBe(25);
      expect(result.surgeMultiplier).toBe(1);
      expect(result.minOrderValue).toBe(0);
      expect(result.status).toBe('ACTIVE');
      expect(result.polygon.type).toBe('Polygon');
      expect(result.polygon.coordinates).toHaveLength(1);
      expect(result.polygon.coordinates[0]).toHaveLength(5);
    });

    it('create rejects unknown city', async () => {
      await expect(
        service.create({
          cityId: 'cnonexistentdddddddd',
          code: 'Z-NOCITY',
          nameEn: 'X',
          nameAr: 'X',
          baseDeliveryFee: 10,
          polygon: squarePolygon(31, 30),
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('findById returns the polygon as GeoJSON', async () => {
      const created = await service.create({
        cityId: testCityId,
        code: 'Z-FIND',
        nameEn: 'F',
        nameAr: 'ف',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.0, 30.0),
      });
      const found = await service.findById(created.id);
      expect(found.id).toBe(created.id);
      expect(found.polygon.type).toBe('Polygon');
    });

    it('listByCity filters by city and returns only ACTIVE', async () => {
      await service.create({
        cityId: testCityId,
        code: 'Z-A',
        nameEn: 'A',
        nameAr: 'أ',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.0, 30.0),
        status: 'ACTIVE',
      });
      await service.create({
        cityId: testCityId,
        code: 'Z-B',
        nameEn: 'B',
        nameAr: 'ب',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.5, 30.0),
        status: 'INACTIVE',
      });
      const list = await service.listByCity(testCityId);
      const codes = list.map((z) => z.code);
      expect(codes).toContain('Z-A');
      expect(codes).not.toContain('Z-B');
    });

    it('update modifies fields and polygon', async () => {
      const created = await service.create({
        cityId: testCityId,
        code: 'Z-UPD',
        nameEn: 'Old',
        nameAr: 'قديم',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.0, 30.0),
      });
      const updated = await service.update(created.id, {
        nameEn: 'New',
        baseDeliveryFee: 99,
        polygon: squarePolygon(50, 25),
      });
      expect(updated.nameEn).toBe('New');
      expect(updated.baseDeliveryFee).toBe(99);
      // The polygon center should now reflect the new coordinates.
      const ring = updated.polygon.coordinates[0];
      expect(ring[0][0]).toBeCloseTo(50 - 0.05);
      expect(ring[0][1]).toBeCloseTo(25 - 0.05);
    });

    it('update with no changes (only updatedAt) still returns zone', async () => {
      const created = await service.create({
        cityId: testCityId,
        code: 'Z-NOOP',
        nameEn: 'N',
        nameAr: 'ن',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31, 30),
      });
      const result = await service.update(created.id, {});
      expect(result.id).toBe(created.id);
    });

    it('update on unknown id throws NotFoundException', async () => {
      await expect(service.update('cnotfound', { nameEn: 'X' })).rejects.toThrow(NotFoundException);
    });

    it('delete removes the zone', async () => {
      const created = await service.create({
        cityId: testCityId,
        code: 'Z-DEL',
        nameEn: 'D',
        nameAr: 'د',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31, 30),
      });
      await service.delete(created.id);
      await expect(service.findById(created.id)).rejects.toThrow(NotFoundException);
    });
  });

  describe('findContainingZone', () => {
    it('returns the zone for a point inside it', async () => {
      const created = await service.create({
        cityId: testCityId,
        code: 'Z-IN',
        nameEn: 'In',
        nameAr: 'داخل',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.2, 30.0, 0.1),
      });
      const result = await service.findContainingZone(30.0, 31.2);
      expect(result).not.toBeNull();
      expect(result?.id).toBe(created.id);
    });

    it('returns null for a point outside all zones', async () => {
      await service.create({
        cityId: testCityId,
        code: 'Z-OUT',
        nameEn: 'Out',
        nameAr: 'خارج',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.2, 30.0, 0.05),
      });
      const result = await service.findContainingZone(80.0, 80.0);
      expect(result).toBeNull();
    });

    it('returns null when no zones exist', async () => {
      const result = await service.findContainingZone(0, 0);
      expect(result).toBeNull();
    });

    it('skips INACTIVE zones', async () => {
      await service.create({
        cityId: testCityId,
        code: 'Z-INA',
        nameEn: 'Inactive',
        nameAr: 'غير',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.2, 30.0, 0.1),
        status: 'INACTIVE',
      });
      const result = await service.findContainingZone(30.0, 31.2);
      expect(result).toBeNull();
    });
  });

  describe('Redis cache', () => {
    it('caches findContainingZone result on second call (no DB hit)', async () => {
      await service.create({
        cityId: testCityId,
        code: 'Z-CACHE',
        nameEn: 'Cache',
        nameAr: 'مخبأ',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.2, 30.0, 0.1),
      });

      // First call populates the cache.
      const first = await service.findContainingZone(30.0, 31.2);
      expect(first).not.toBeNull();

      // Spy on raw query — the second call should hit the cache, no SQL.
      const spy = vi.spyOn(prisma, '$queryRawUnsafe');
      const second = await service.findContainingZone(30.0, 31.2);
      expect(second).not.toBeNull();
      expect(second?.id).toBe(first?.id);
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it('caches the NULL result for points outside any zone', async () => {
      // Verify NULL caching: first call hits DB, second skips it.
      const first = await service.findContainingZone(80, 80);
      expect(first).toBeNull();

      const spy = vi.spyOn(prisma, '$queryRawUnsafe');
      const second = await service.findContainingZone(80, 80);
      expect(second).toBeNull();
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it('invalidateZoneCache() clears cached results', async () => {
      await service.create({
        cityId: testCityId,
        code: 'Z-INV',
        nameEn: 'Inv',
        nameAr: 'إ',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.2, 30.0, 0.1),
      });
      // Populate cache.
      await service.findContainingZone(30.0, 31.2);
      // Invalidate.
      await service.invalidateZoneCache();
      // Next call must hit DB again.
      const spy = vi.spyOn(prisma, '$queryRawUnsafe');
      await service.findContainingZone(30.0, 31.2);
      expect(spy).toHaveBeenCalled();
      spy.mockRestore();
    });

    it('update invalidates the cache automatically', async () => {
      const created = await service.create({
        cityId: testCityId,
        code: 'Z-AUTO-INV',
        nameEn: 'Auto',
        nameAr: 'أ',
        baseDeliveryFee: 10,
        polygon: squarePolygon(31.2, 30.0, 0.1),
      });
      // Populate cache.
      await service.findContainingZone(30.0, 31.2);
      // Update should invalidate.
      await service.update(created.id, { baseDeliveryFee: 99 });
      // Next call must hit DB.
      const spy = vi.spyOn(prisma, '$queryRawUnsafe');
      const after = await service.findContainingZone(30.0, 31.2);
      expect(spy).toHaveBeenCalled();
      expect(after?.baseDeliveryFee).toBe(99);
      spy.mockRestore();
    });
  });
});

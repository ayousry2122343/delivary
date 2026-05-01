import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CitiesService } from './cities.service';

describe('CitiesService', () => {
  let prisma: PrismaService;
  let service: CitiesService;
  const cityCodes: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.onModuleInit();
    service = new CitiesService(prisma);
  });

  afterAll(async () => {
    if (cityCodes.length > 0) {
      await prisma.city.deleteMany({ where: { code: { in: cityCodes } } });
    }
    await prisma.onModuleDestroy();
  });

  beforeEach(async () => {
    if (cityCodes.length > 0) {
      await prisma.city.deleteMany({ where: { code: { in: cityCodes } } });
    }
  });

  async function createTestCity(
    countryCode: string,
    code: string,
    isActive: boolean,
  ) {
    const country = await prisma.country.findUniqueOrThrow({ where: { code: countryCode } });
    cityCodes.push(code);
    return prisma.city.create({
      data: {
        countryId: country.id,
        code,
        nameEn: `Test ${code}`,
        nameAr: `اختبار ${code}`,
        centerLat: 30,
        centerLng: 31,
        isActive,
      },
    });
  }

  it('listByCountry returns cities for that country', async () => {
    await createTestCity('EG', 'TST-CAI', true);
    await createTestCity('EG', 'TST-ALX', true);

    const result = await service.listByCountry('EG');
    const codes = result.map((c) => c.code);
    expect(codes).toContain('TST-CAI');
    expect(codes).toContain('TST-ALX');
    for (const c of result) expect(c.countryCode).toBe('EG');
  });

  it('listByCountry handles lowercase input', async () => {
    await createTestCity('EG', 'TST-LOW', true);
    const result = await service.listByCountry('eg');
    expect(result.find((c) => c.code === 'TST-LOW')).toBeDefined();
  });

  it('listByCountry returns empty array for unknown country code', async () => {
    const result = await service.listByCountry('XX');
    expect(result).toEqual([]);
  });

  it('listByCountry excludes inactive cities', async () => {
    await createTestCity('EG', 'TST-INACT', false);
    const result = await service.listByCountry('EG');
    expect(result.find((c) => c.code === 'TST-INACT')).toBeUndefined();
  });

  it('findById returns city with country code populated', async () => {
    const created = await createTestCity('SA', 'TST-RUH', true);
    const result = await service.findById(created.id);
    expect(result).not.toBeNull();
    expect(result?.code).toBe('TST-RUH');
    expect(result?.countryCode).toBe('SA');
  });

  it('findById returns null for inactive city', async () => {
    const created = await createTestCity('SA', 'TST-X', false);
    const result = await service.findById(created.id);
    expect(result).toBeNull();
  });

  it('findById returns null for unknown id', async () => {
    const result = await service.findById('cnonexistentidddddd');
    expect(result).toBeNull();
  });
});

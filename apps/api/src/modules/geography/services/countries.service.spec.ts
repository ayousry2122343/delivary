import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CountriesService } from './countries.service';

describe('CountriesService', () => {
  let prisma: PrismaService;
  let service: CountriesService;
  const tempCodes: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.onModuleInit();
    service = new CountriesService(prisma);
  });

  afterAll(async () => {
    if (tempCodes.length > 0) {
      await prisma.country.deleteMany({ where: { code: { in: tempCodes } } });
    }
    await prisma.onModuleDestroy();
  });

  beforeEach(async () => {
    // Make sure base 3 are active for these tests.
    await prisma.country.updateMany({
      where: { code: { in: ['EG', 'SA', 'AE'] } },
      data: { isActive: true },
    });
  });

  it('listActive returns at least 3 active countries (EG, SA, AE)', async () => {
    const result = await service.listActive();
    const codes = result.map((c) => c.code);
    expect(codes).toContain('EG');
    expect(codes).toContain('SA');
    expect(codes).toContain('AE');
    for (const c of result) expect(c.isActive).toBe(true);
  });

  it('listActive excludes inactive countries', async () => {
    const code = 'ZZ';
    tempCodes.push(code);
    await prisma.country.upsert({
      where: { code },
      update: { isActive: false },
      create: {
        code,
        nameEn: 'Zedland',
        nameAr: 'زد',
        currency: 'ZED',
        vatPercent: 0,
        phonePrefix: '+999',
        isActive: false,
      },
    });
    const result = await service.listActive();
    expect(result.find((c) => c.code === 'ZZ')).toBeUndefined();
  });

  it('listActive sorts by code ascending', async () => {
    const result = await service.listActive();
    const codes = result.map((c) => c.code);
    const sorted = [...codes].sort();
    expect(codes).toEqual(sorted);
  });

  it('findByCode("EG") returns Egypt', async () => {
    const result = await service.findByCode('EG');
    expect(result).not.toBeNull();
    expect(result?.code).toBe('EG');
    expect(result?.nameEn).toBe('Egypt');
    expect(result?.currency).toBe('EGP');
  });

  it('findByCode("eg") (lowercase) is uppercased and returns Egypt', async () => {
    const result = await service.findByCode('eg');
    expect(result).not.toBeNull();
    expect(result?.code).toBe('EG');
  });

  it('findByCode("XX") returns null when country does not exist', async () => {
    const result = await service.findByCode('XX');
    expect(result).toBeNull();
  });

  it('findByCode returns null for inactive country', async () => {
    const code = 'YY';
    tempCodes.push(code);
    await prisma.country.upsert({
      where: { code },
      update: { isActive: false },
      create: {
        code,
        nameEn: 'Yland',
        nameAr: 'واي',
        currency: 'YYY',
        vatPercent: 0,
        phonePrefix: '+998',
        isActive: false,
      },
    });
    const result = await service.findByCode('YY');
    expect(result).toBeNull();
  });
});

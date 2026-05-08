import { Test } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';

function createMockPrisma() {
  return {
    order: {
      count: vi.fn().mockResolvedValue(0),
      aggregate: vi.fn().mockResolvedValue({ _sum: { total: null } }),
    },
    review: {
      aggregate: vi.fn().mockResolvedValue({ _avg: { overallRating: null } }),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
}

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let prisma: ReturnType<typeof createMockPrisma>;
  let tenantCtx: { getTenantId: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    prisma = createMockPrisma();
    tenantCtx = { getTenantId: vi.fn().mockReturnValue('tenant-1') };

    const module = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: prisma },
        { provide: TenantContextService, useValue: tenantCtx },
      ],
    }).compile();

    service = module.get(AnalyticsService);
  });

  describe('getDashboard', () => {
    it('returns zero-filled defaults when no data exists', async () => {
      const result = await service.getDashboard({});

      expect(result.orderCount).toBe(0);
      expect(result.revenue).toBe(0);
      expect(result.avgDeliveryMinutes).toBeNull();
      expect(result.avgRating).toBeNull();
      expect(result.activeDrivers).toBe(0);
      expect(result.activeCustomers).toBe(0);
      expect(result.topProducts).toEqual([]);
    });
  });

  describe('getVendorDashboard', () => {
    it('returns zero-filled defaults for new vendor', async () => {
      const result = await service.getVendorDashboard('vendor-1', {});

      expect(result.orderCount).toBe(0);
      expect(result.revenue).toBe(0);
      expect(result.topProducts).toEqual([]);
    });
  });

  describe('getDriverDashboard', () => {
    it('returns zero-filled defaults for new driver', async () => {
      prisma.$queryRaw.mockResolvedValue([
        {
          deliveryCount: BigInt(0),
          totalEarnings: null,
          avgRating: null,
          avgDeliveryMinutes: null,
        },
      ]);

      const result = await service.getDriverDashboard('driver-1', {});

      expect(result.deliveryCount).toBe(0);
      expect(result.totalEarnings).toBe(0);
      expect(result.avgRating).toBeNull();
      expect(result.avgDeliveryMinutes).toBeNull();
    });
  });

  describe('getTimeSeries', () => {
    it('returns empty array when no data', async () => {
      const result = await service.getTimeSeries({});
      expect(result).toEqual([]);
    });
  });

  describe('getTopVendors', () => {
    it('returns empty array when no orders', async () => {
      const result = await service.getTopVendors({});
      expect(result).toEqual({ data: [], total: 0 });
    });
  });

  describe('getTopProducts', () => {
    it('returns empty array when no orders', async () => {
      const result = await service.getTopProducts({});
      expect(result).toEqual({ data: [], total: 0 });
    });
  });

  describe('date validation', () => {
    it('throws BadRequestException when from > to', async () => {
      await expect(
        service.getDashboard({ from: '2026-05-10', to: '2026-05-01' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when range exceeds 365 days', async () => {
      await expect(
        service.getDashboard({ from: '2024-01-01', to: '2026-05-01' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  it('throws ForbiddenException when no tenant context', async () => {
    tenantCtx.getTenantId.mockReturnValue(null);
    await expect(service.getDashboard({})).rejects.toThrow(ForbiddenException);
  });
});

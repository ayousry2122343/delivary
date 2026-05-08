import { Test } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SnapshotService } from './snapshot.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

describe('SnapshotService', () => {
  let service: SnapshotService;
  let prisma: Record<string, any>;

  beforeEach(async () => {
    prisma = {
      tenant: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'tenant-1' },
          { id: 'tenant-2' },
        ]),
      },
      vendor: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      dailyAnalyticsSnapshot: {
        upsert: vi.fn().mockResolvedValue({}),
      },
      driverDailyStats: {
        upsert: vi.fn().mockResolvedValue({}),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
    };

    const module = await Test.createTestingModule({
      providers: [
        SnapshotService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(SnapshotService);
  });

  it('processes all tenants', async () => {
    await service.computeDailySnapshots();

    expect(prisma.tenant.findMany).toHaveBeenCalledOnce();
    expect(prisma.dailyAnalyticsSnapshot.upsert).toHaveBeenCalledTimes(2);
  });

  it('upserts tenant-wide snapshot with correct unique key', async () => {
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);

    await service.computeDailySnapshots();

    expect(prisma.dailyAnalyticsSnapshot.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId_vendorId_date: expect.objectContaining({
            tenantId: 'tenant-1',
            vendorId: null,
          }),
        }),
      }),
    );
  });

  it('continues processing when one tenant fails', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

    prisma.tenant.findMany.mockResolvedValue([
      { id: 'tenant-fail' },
      { id: 'tenant-ok' },
    ]);

    let callCount = 0;
    prisma.$queryRaw.mockImplementation(() => {
      callCount++;
      if (callCount <= 1) throw new Error('DB error');
      return Promise.resolve([]);
    });

    await service.computeDailySnapshots();

    expect(prisma.dailyAnalyticsSnapshot.upsert).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('upserts per-vendor snapshots', async () => {
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);
    prisma.vendor.findMany.mockResolvedValue([
      { id: 'vendor-1' },
      { id: 'vendor-2' },
    ]);

    await service.computeDailySnapshots();

    // 1 tenant-wide + 2 vendor-scoped = 3 upserts
    expect(prisma.dailyAnalyticsSnapshot.upsert).toHaveBeenCalledTimes(3);
  });

  it('is idempotent — upsert overwrites same date', async () => {
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);

    await service.computeDailySnapshots();
    await service.computeDailySnapshots();

    // Both calls should succeed (upsert, not create)
    expect(prisma.dailyAnalyticsSnapshot.upsert).toHaveBeenCalledTimes(2);
  });

  it('upserts DriverDailyStats per driver', async () => {
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);

    // We need to distinguish between calls: aggregates returns empty, driver stats returns 2 drivers.
    // The service calls $queryRaw 3 times per tenant: aggregates, topProducts, driverStats.
    let rawCallCount = 0;
    prisma.$queryRaw.mockImplementation(() => {
      rawCallCount++;
      // 3rd call per tenant is computeDriverStats
      if (rawCallCount === 3) {
        return Promise.resolve([
          { driverId: 'driver-1', deliveryCount: BigInt(5), totalEarnings: 100.0, avgRating: 4.5, avgDeliveryMinutes: 22.0 },
          { driverId: 'driver-2', deliveryCount: BigInt(3), totalEarnings: 60.0, avgRating: 3.8, avgDeliveryMinutes: 30.0 },
        ]);
      }
      return Promise.resolve([]);
    });

    await service.computeDailySnapshots();

    expect(prisma.driverDailyStats.upsert).toHaveBeenCalledTimes(2);
  });
});

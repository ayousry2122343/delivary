import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { TenantPlanTier, UsageMetric } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantUsageService } from './tenant-usage.service';

describe('TenantUsageService', () => {
  let prisma: PrismaService;
  let usage: TenantUsageService;
  const createdTenantIds: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.onModuleInit();
    usage = new TenantUsageService(prisma);
  });

  afterAll(async () => {
    if (createdTenantIds.length > 0) {
      await prisma.tenantUsage.deleteMany({ where: { tenantId: { in: createdTenantIds } } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId: { in: createdTenantIds } } });
      await prisma.tenant.deleteMany({ where: { id: { in: createdTenantIds } } });
    }
    await prisma.onModuleDestroy();
  });

  async function createTestTenant(planTier: TenantPlanTier = TenantPlanTier.STARTER) {
    const tenant = await prisma.tenant.create({
      data: { slug: `usage-${Date.now()}-${Math.floor(Math.random() * 10000)}`, name: 'Usage' },
    });
    createdTenantIds.push(tenant.id);
    const plan = await prisma.tenantPlan.findUnique({ where: { tier: planTier } });
    if (plan) {
      await prisma.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          status: 'TRIALING',
          currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
        },
      });
    }
    return tenant;
  }

  it('increment creates a row when none exists for the current month', async () => {
    const tenant = await createTestTenant();
    await usage.increment(tenant.id, UsageMetric.ORDERS);
    const current = await usage.getCurrentUsage(tenant.id, UsageMetric.ORDERS);
    expect(current).toBe(1);
  });

  it('increment updates count when row exists for the current month', async () => {
    const tenant = await createTestTenant();
    await usage.increment(tenant.id, UsageMetric.VENDORS);
    await usage.increment(tenant.id, UsageMetric.VENDORS, 4);
    const current = await usage.getCurrentUsage(tenant.id, UsageMetric.VENDORS);
    expect(current).toBe(5);
  });

  it('getCurrentUsage returns 0 for no row', async () => {
    const tenant = await createTestTenant();
    const current = await usage.getCurrentUsage(tenant.id, UsageMetric.DRIVERS);
    expect(current).toBe(0);
  });

  it('getCurrentSnapshot returns all 4 metrics with defaults at 0', async () => {
    const tenant = await createTestTenant();
    const snap = await usage.getCurrentSnapshot(tenant.id);
    expect(snap).toEqual({ ORDERS: 0, VENDORS: 0, DRIVERS: 0, ADMIN_USERS: 0 });
  });

  it('getCurrentSnapshot reflects multiple incremented metrics', async () => {
    const tenant = await createTestTenant();
    await usage.increment(tenant.id, UsageMetric.ORDERS, 3);
    await usage.increment(tenant.id, UsageMetric.VENDORS);
    const snap = await usage.getCurrentSnapshot(tenant.id);
    expect(snap.ORDERS).toBe(3);
    expect(snap.VENDORS).toBe(1);
    expect(snap.DRIVERS).toBe(0);
    expect(snap.ADMIN_USERS).toBe(0);
  });

  it('checkLimit returns atLimit=false when current < limit', async () => {
    const tenant = await createTestTenant(TenantPlanTier.STARTER);
    const result = await usage.checkLimit(tenant.id, UsageMetric.VENDORS);
    expect(result.atLimit).toBe(false);
    expect(result.current).toBe(0);
    expect(result.limit).toBeGreaterThan(0);
  });

  it('checkLimit returns atLimit=true when current >= limit', async () => {
    const tenant = await createTestTenant(TenantPlanTier.STARTER);
    const plan = await prisma.tenantPlan.findUnique({ where: { tier: TenantPlanTier.STARTER } });
    const limit = plan!.maxVendors;
    // Increment to the limit
    await usage.increment(tenant.id, UsageMetric.VENDORS, limit);
    const result = await usage.checkLimit(tenant.id, UsageMetric.VENDORS);
    expect(result.atLimit).toBe(true);
    expect(result.current).toBe(limit);
    expect(result.limit).toBe(limit);
  });

  it('checkLimit with unlimited plan limit (-1) → atLimit=false even with high usage', async () => {
    const tenant = await createTestTenant(TenantPlanTier.ENTERPRISE);
    const plan = await prisma.tenantPlan.findUnique({ where: { tier: TenantPlanTier.ENTERPRISE } });
    if (plan!.maxOrdersPerMonth !== -1) {
      // Skip if Enterprise isn't unlimited orders in this seed.
      return;
    }
    await usage.increment(tenant.id, UsageMetric.ORDERS, 1_000_000);
    const result = await usage.checkLimit(tenant.id, UsageMetric.ORDERS);
    expect(result.atLimit).toBe(false);
    expect(result.limit).toBe(-1);
  });
});

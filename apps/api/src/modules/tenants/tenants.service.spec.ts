import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { TenantsService } from './tenants.service';

describe('TenantsService', () => {
  let prisma: PrismaService;
  let redis: RedisService;
  let service: TenantsService;
  const testIds: string[] = [];
  const cacheKeys: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaService();
    redis = new RedisService();
    await prisma.onModuleInit();
    await redis.onModuleInit();
    service = new TenantsService(prisma, redis);
  });

  afterAll(async () => {
    if (testIds.length > 0) {
      await prisma.tenantSubscription.deleteMany({ where: { tenantId: { in: testIds } } });
      await prisma.tenant.deleteMany({ where: { id: { in: testIds } } });
    }
    if (cacheKeys.length > 0) {
      await redis.client.del(...cacheKeys);
    }
    await prisma.onModuleDestroy();
    await redis.onModuleDestroy();
  });

  beforeEach(async () => {
    // Clear all tenant cache keys we have used
    if (cacheKeys.length > 0) {
      await redis.client.del(...cacheKeys);
    }
  });

  function trackSlug(slug: string) {
    cacheKeys.push(`tenant:${slug}`);
  }

  it('findBySlugOrDomain returns tenant when found by slug', async () => {
    const slug = `test-tenant-slug-${Date.now()}`;
    trackSlug(slug);
    const created = await prisma.tenant.create({
      data: { slug, name: 'Test Tenant Slug' },
    });
    testIds.push(created.id);

    const result = await service.findBySlugOrDomain(slug);
    expect(result).not.toBeNull();
    expect(result?.id).toBe(created.id);
    expect(result?.slug).toBe(slug);
  });

  it('returns tenant when found by customDomain', async () => {
    const slug = `test-tenant-cd-${Date.now()}`;
    const customDomain = `cd-${Date.now()}.example.com`;
    trackSlug(slug);
    trackSlug(customDomain);
    const created = await prisma.tenant.create({
      data: { slug, name: 'CD Tenant', customDomain },
    });
    testIds.push(created.id);

    const result = await service.findBySlugOrDomain(customDomain);
    expect(result).not.toBeNull();
    expect(result?.id).toBe(created.id);
  });

  it('returns null for unknown slug', async () => {
    const slug = `nonexistent-${Date.now()}`;
    trackSlug(slug);
    const result = await service.findBySlugOrDomain(slug);
    expect(result).toBeNull();
  });

  it('returns null for soft-deleted tenant (deletedAt set)', async () => {
    const slug = `test-deleted-${Date.now()}`;
    trackSlug(slug);
    const created = await prisma.tenant.create({
      data: { slug, name: 'Deleted Tenant', deletedAt: new Date() },
    });
    testIds.push(created.id);

    const result = await service.findBySlugOrDomain(slug);
    expect(result).toBeNull();
  });

  it('caches result on first call, returns cached on second', async () => {
    const slug = `test-cache-${Date.now()}`;
    trackSlug(slug);
    const created = await prisma.tenant.create({
      data: { slug, name: 'Cache Tenant' },
    });
    testIds.push(created.id);

    // First call: miss → DB → cache write
    const r1 = await service.findBySlugOrDomain(slug);
    expect(r1?.id).toBe(created.id);

    // Verify cache key is set
    const cached = await redis.client.get(`tenant:${slug}`);
    expect(cached).not.toBeNull();

    // Second call: returns cached value (date should be a Date instance)
    const r2 = await service.findBySlugOrDomain(slug);
    expect(r2?.id).toBe(created.id);
    expect(r2?.createdAt).toBeInstanceOf(Date);
  });

  it('invalidateCache deletes the redis key', async () => {
    const slug = `test-invalidate-${Date.now()}`;
    trackSlug(slug);
    const created = await prisma.tenant.create({
      data: { slug, name: 'Invalidate Tenant' },
    });
    testIds.push(created.id);

    await service.findBySlugOrDomain(slug);
    expect(await redis.client.get(`tenant:${slug}`)).not.toBeNull();

    await service.invalidateCache(slug);
    expect(await redis.client.get(`tenant:${slug}`)).toBeNull();
  });

  it('checkActiveStatus returns active=true for ACTIVE tenant with valid subscription', async () => {
    const slug = `test-active-${Date.now()}`;
    trackSlug(slug);
    const tenant = await prisma.tenant.create({
      data: { slug, name: 'Active Tenant', status: 'ACTIVE' },
    });
    testIds.push(tenant.id);

    const plan = await prisma.tenantPlan.findUnique({ where: { tier: 'STARTER' } });
    if (plan) {
      const future = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await prisma.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          status: 'ACTIVE',
          currentPeriodEnd: future,
        },
      });
    }

    const status = await service.checkActiveStatus(tenant.id);
    expect(status.active).toBe(true);
  });

  it('checkActiveStatus returns active=false with reason for SUSPENDED tenant', async () => {
    const slug = `test-suspended-${Date.now()}`;
    trackSlug(slug);
    const tenant = await prisma.tenant.create({
      data: { slug, name: 'Suspended Tenant', status: 'SUSPENDED' },
    });
    testIds.push(tenant.id);

    const status = await service.checkActiveStatus(tenant.id);
    expect(status.active).toBe(false);
    expect(status.reason).toMatch(/suspended/i);
  });

  it('checkActiveStatus returns active=false for tenant with subscription past currentPeriodEnd', async () => {
    const slug = `test-expired-${Date.now()}`;
    trackSlug(slug);
    const tenant = await prisma.tenant.create({
      data: { slug, name: 'Expired Tenant', status: 'ACTIVE' },
    });
    testIds.push(tenant.id);

    const plan = await prisma.tenantPlan.findUnique({ where: { tier: 'STARTER' } });
    if (plan) {
      const past = new Date(Date.now() - 24 * 60 * 60 * 1000);
      await prisma.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          status: 'ACTIVE',
          currentPeriodEnd: past,
        },
      });
    }

    const status = await service.checkActiveStatus(tenant.id);
    expect(status.active).toBe(false);
    expect(status.reason).toMatch(/period/i);
  });

  it('checkActiveStatus returns active=false for non-existent tenant', async () => {
    const status = await service.checkActiveStatus('nonexistent-id-zzzzz');
    expect(status.active).toBe(false);
    expect(status.reason).toMatch(/not found/i);
  });
});

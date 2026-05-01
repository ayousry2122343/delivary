import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { ClsServiceManager, ClsService } from 'nestjs-cls';
import { PrismaService } from './prisma.service';
import { TenantAwarePrismaService } from './tenant-aware-prisma.service';

// The Prisma $extends return type is intentionally opaque; cast through a
// minimal shape that mirrors PrismaClient.user for the operations we use.
type AwareClient = {
  user: {
    findMany: (args?: unknown) => Promise<Array<{ id: string; tenantId: string | null; fullName: string | null }>>;
    create: (args: unknown) => Promise<{ id: string; tenantId: string | null }>;
    updateMany: (args: unknown) => Promise<{ count: number }>;
  };
};

describe('TenantAware Prisma extension', () => {
  let prisma: PrismaService;
  let cls: ClsService;
  let aware: TenantAwarePrismaService;
  let client: AwareClient;
  const createdTenantIds: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.onModuleInit();
    cls = ClsServiceManager.getClsService();
    aware = new TenantAwarePrismaService(prisma, cls);
    aware.onModuleInit();
    client = aware.client as unknown as AwareClient;
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    if (createdTenantIds.length > 0) {
      await prisma.tenant.deleteMany({ where: { id: { in: createdTenantIds } } });
    }
    await prisma.onModuleDestroy();
  });

  it('with tenantId in CLS: findMany returns only that tenant\'s users', async () => {
    const tA = await prisma.tenant.create({
      data: { slug: `ext-a-${Date.now()}`, name: 'Ext A' },
    });
    const tB = await prisma.tenant.create({
      data: { slug: `ext-b-${Date.now()}`, name: 'Ext B' },
    });
    createdTenantIds.push(tA.id, tB.id);

    const uA = await prisma.user.create({
      data: { tenantId: tA.id, role: 'CUSTOMER', phone: `+19000${Date.now()}1` },
    });
    const uB = await prisma.user.create({
      data: { tenantId: tB.id, role: 'CUSTOMER', phone: `+19000${Date.now()}2` },
    });
    createdUserIds.push(uA.id, uB.id);

    const result = await cls.runWith({}, async () => {
      cls.set('tenantId', tA.id);
      return client.user.findMany({
        where: { id: { in: [uA.id, uB.id] } },
      });
    });

    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe(uA.id);
  });

  it('with tenantId in CLS: create auto-injects tenantId', async () => {
    const tC = await prisma.tenant.create({
      data: { slug: `ext-c-${Date.now()}`, name: 'Ext C' },
    });
    createdTenantIds.push(tC.id);

    const created = await cls.runWith({}, async () => {
      cls.set('tenantId', tC.id);
      return client.user.create({
        data: {
          role: 'CUSTOMER',
          phone: `+19001${Date.now()}1`,
        } as never, // tenantId omitted on purpose; extension injects it
      });
    });

    createdUserIds.push(created.id);
    expect(created.tenantId).toBe(tC.id);
  });

  it('with NO tenantId in CLS: behaves as plain client (passes through)', async () => {
    const tD = await prisma.tenant.create({
      data: { slug: `ext-d-${Date.now()}`, name: 'Ext D' },
    });
    createdTenantIds.push(tD.id);
    const uD = await prisma.user.create({
      data: { tenantId: tD.id, role: 'CUSTOMER', phone: `+19002${Date.now()}1` },
    });
    createdUserIds.push(uD.id);

    // Outside CLS context - should pass through and return whatever filter matches
    const all = await client.user.findMany({ where: { id: uD.id } });
    expect(all).toHaveLength(1);
    expect(all[0]?.tenantId).toBe(tD.id);
  });

  it('updateMany with tenantId in CLS scopes the where clause', async () => {
    const tE = await prisma.tenant.create({
      data: { slug: `ext-e-${Date.now()}`, name: 'Ext E' },
    });
    const tF = await prisma.tenant.create({
      data: { slug: `ext-f-${Date.now()}`, name: 'Ext F' },
    });
    createdTenantIds.push(tE.id, tF.id);
    const uE = await prisma.user.create({
      data: { tenantId: tE.id, role: 'CUSTOMER', phone: `+19003${Date.now()}1`, fullName: 'pre' },
    });
    const uF = await prisma.user.create({
      data: { tenantId: tF.id, role: 'CUSTOMER', phone: `+19003${Date.now()}2`, fullName: 'pre' },
    });
    createdUserIds.push(uE.id, uF.id);

    await cls.runWith({}, async () => {
      cls.set('tenantId', tE.id);
      // Try to update both rows; extension should restrict to tenant E
      await client.user.updateMany({
        where: { id: { in: [uE.id, uF.id] } },
        data: { fullName: 'post' },
      });
    });

    const eRow = await prisma.user.findUnique({ where: { id: uE.id } });
    const fRow = await prisma.user.findUnique({ where: { id: uF.id } });
    expect(eRow?.fullName).toBe('post');
    expect(fRow?.fullName).toBe('pre'); // unaffected
  });

  it('cannot read another tenant\'s user when CLS is set to tenant A', async () => {
    const tG = await prisma.tenant.create({
      data: { slug: `ext-g-${Date.now()}`, name: 'Ext G' },
    });
    const tH = await prisma.tenant.create({
      data: { slug: `ext-h-${Date.now()}`, name: 'Ext H' },
    });
    createdTenantIds.push(tG.id, tH.id);
    const uG = await prisma.user.create({
      data: { tenantId: tG.id, role: 'CUSTOMER', phone: `+19004${Date.now()}1` },
    });
    const uH = await prisma.user.create({
      data: { tenantId: tH.id, role: 'CUSTOMER', phone: `+19004${Date.now()}2` },
    });
    createdUserIds.push(uG.id, uH.id);

    const result = await cls.runWith({}, async () => {
      cls.set('tenantId', tG.id);
      return client.user.findMany({
        where: { id: { in: [uG.id, uH.id] } },
      });
    });

    expect(result.map((u) => u.id)).toEqual([uG.id]);
  });
});

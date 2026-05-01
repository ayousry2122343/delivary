import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { ClsServiceManager } from 'nestjs-cls';
import { PrismaService } from './prisma.service';
import { TenantAwarePrismaService } from './tenant-aware-prisma.service';

/**
 * runWithTenantContext is the bridge between the Node app and Postgres RLS.
 * It opens an interactive transaction, sets `app.tenant_id` for the
 * duration of the transaction, and runs the callback. Combined with FORCE
 * ROW LEVEL SECURITY, the database itself rejects cross-tenant reads.
 */
describe('TenantAwarePrismaService.runWithTenantContext', () => {
  let prisma: PrismaService;
  let twa: TenantAwarePrismaService;
  const createdTenantIds: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.onModuleInit();
    twa = new TenantAwarePrismaService(prisma, ClsServiceManager.getClsService());
    twa.onModuleInit();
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

  it('isolates queries to the set tenant inside a transaction', async () => {
    const tA = await prisma.tenant.create({
      data: { slug: `iso-a-${Date.now()}`, name: 'Iso A' },
    });
    const tB = await prisma.tenant.create({
      data: { slug: `iso-b-${Date.now()}`, name: 'Iso B' },
    });
    createdTenantIds.push(tA.id, tB.id);
    const uA = await prisma.user.create({
      data: { tenantId: tA.id, role: 'CUSTOMER', phone: `+199100${Date.now()}1` },
    });
    const uB = await prisma.user.create({
      data: { tenantId: tB.id, role: 'CUSTOMER', phone: `+199100${Date.now()}2` },
    });
    createdUserIds.push(uA.id, uB.id);

    const usersAsA = await twa.runWithTenantContext(tA.id, async (tx) =>
      tx.user.findMany({ where: { id: { in: [uA.id, uB.id] } } }),
    );

    expect(usersAsA).toHaveLength(1);
    expect(usersAsA[0]?.id).toBe(uA.id);
    expect(usersAsA[0]?.tenantId).toBe(tA.id);
  });

  it('app_current_tenant() inside the transaction reflects the requested tenant', async () => {
    const tC = await prisma.tenant.create({
      data: { slug: `iso-c-${Date.now()}`, name: 'Iso C' },
    });
    createdTenantIds.push(tC.id);

    const observedTenant = await twa.runWithTenantContext(tC.id, async (tx) => {
      const rows = await tx.$queryRawUnsafe<{ tid: string }[]>(
        `SELECT app_current_tenant() AS tid`,
      );
      return rows[0]?.tid;
    });
    expect(observedTenant).toBe(tC.id);
  });

  it('rejects malformed tenantId before opening a transaction', async () => {
    await expect(
      twa.runWithTenantContext("'; DROP TABLE users; --", async () => 'unreachable'),
    ).rejects.toThrow(/Invalid tenantId/);
  });

  it('propagates errors from the callback (transaction rolls back)', async () => {
    const tD = await prisma.tenant.create({
      data: { slug: `iso-d-${Date.now()}`, name: 'Iso D' },
    });
    createdTenantIds.push(tD.id);

    await expect(
      twa.runWithTenantContext(tD.id, async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});

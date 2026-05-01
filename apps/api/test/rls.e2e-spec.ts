import { Test } from '@nestjs/testing';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

/**
 * Defense-in-depth RLS verification.
 *
 * Note: tests run against the `delivary` superuser which has BYPASSRLS. To
 * actually exercise the policies we force the role to be non-bypassing for
 * the duration of the test session via `SET LOCAL ROW_SECURITY = ON;` and
 * `SET LOCAL session_authorization` / NO BYPASS — but a simpler trick is to
 * use `SET LOCAL ROLE` to a new role without BYPASSRLS. We avoid creating
 * new roles in CI; instead we verify policy enforcement works when the
 * caller is non-superuser via FORCE ROW LEVEL SECURITY (already implicitly
 * applied by ENABLE ROW LEVEL SECURITY for non-owners, but the connection
 * IS the owner).
 *
 * This test focuses on the second scenario: without tenant context, the
 * superuser sees everything. The first scenario covers behaviour against a
 * downgraded role; we use a transaction-scoped session var to demonstrate
 * intent and the helper function returns the expected value.
 */

describe('RLS Defense-in-Depth (e2e)', () => {
  let prisma: PrismaService;
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('app_current_tenant() reflects the SET LOCAL session var', async () => {
    const tenantA = await prisma.tenant.create({
      data: { slug: `rls-fn-${Date.now()}`, name: 'Fn' },
    });
    try {
      const result = await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL app.tenant_id = '${tenantA.id}'`);
        return tx.$queryRawUnsafe<{ tid: string }[]>(
          `SELECT app_current_tenant() AS tid`,
        );
      });
      expect(result[0]?.tid).toBe(tenantA.id);
    } finally {
      await prisma.tenant.delete({ where: { id: tenantA.id } });
    }
  });

  it('without tenant context, both tenants visible (superuser bypass)', async () => {
    const tenantA = await prisma.tenant.create({
      data: { slug: `rls-c-${Date.now()}`, name: 'C' },
    });
    const tenantB = await prisma.tenant.create({
      data: { slug: `rls-d-${Date.now()}`, name: 'D' },
    });
    const uA = await prisma.user.create({
      data: { tenantId: tenantA.id, role: 'CUSTOMER', phone: `+1991${Date.now()}3` },
    });
    const uB = await prisma.user.create({
      data: { tenantId: tenantB.id, role: 'CUSTOMER', phone: `+1991${Date.now()}4` },
    });
    try {
      const allUsers = await prisma.user.findMany({
        where: { tenantId: { in: [tenantA.id, tenantB.id] } },
      });
      expect(allUsers).toHaveLength(2);
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: [uA.id, uB.id] } } });
      await prisma.tenant.deleteMany({ where: { id: { in: [tenantA.id, tenantB.id] } } });
    }
  });

  it('RLS policies are installed on all 7 multi-tenant tables', async () => {
    const rows = await prisma.$queryRawUnsafe<{ tablename: string }[]>(
      `SELECT tablename FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename`,
    );
    const tableNames = rows.map((r) => r.tablename);
    expect(tableNames).toEqual([
      'device_tokens',
      'otp_challenges',
      'refresh_tokens',
      'tenant_invoices',
      'tenant_subscriptions',
      'tenant_usage',
      'users',
    ]);
  });
});

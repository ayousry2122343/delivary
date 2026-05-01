import { Test } from '@nestjs/testing';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

/**
 * Defense-in-depth RLS verification.
 *
 * After 20260501094843_force_rls, every multi-tenant table has FORCE ROW
 * LEVEL SECURITY enabled — the policies apply even to the table owner /
 * superuser running these tests. Combined with `SET LOCAL app.tenant_id`,
 * the database itself enforces isolation regardless of the application
 * role.
 *
 * The policies include an explicit "OR app_current_tenant() IS NULL"
 * bypass clause so tests / seed scripts with no tenant set still see the
 * full dataset.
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

  it('without tenant context, both tenants visible (NULL bypass clause)', async () => {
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

  it('FORCE RLS blocks cross-tenant reads when downgraded to delivary_app role', async () => {
    const tA = await prisma.tenant.create({
      data: { slug: `rls-force-a-${Date.now()}`, name: 'Force A' },
    });
    const tB = await prisma.tenant.create({
      data: { slug: `rls-force-b-${Date.now()}`, name: 'Force B' },
    });
    const uA = await prisma.user.create({
      data: { tenantId: tA.id, role: 'CUSTOMER', phone: `+1992${Date.now()}1` },
    });
    const uB = await prisma.user.create({
      data: { tenantId: tB.id, role: 'CUSTOMER', phone: `+1992${Date.now()}2` },
    });
    try {
      const visibleAsA = await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL ROLE delivary_app`);
        await tx.$executeRawUnsafe(`SET LOCAL app.tenant_id = '${tA.id}'`);
        return tx.user.findMany({ where: { id: { in: [uA.id, uB.id] } } });
      });
      expect(visibleAsA).toHaveLength(1);
      expect(visibleAsA[0]?.id).toBe(uA.id);

      const visibleAsB = await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL ROLE delivary_app`);
        await tx.$executeRawUnsafe(`SET LOCAL app.tenant_id = '${tB.id}'`);
        return tx.user.findMany({ where: { id: { in: [uA.id, uB.id] } } });
      });
      expect(visibleAsB).toHaveLength(1);
      expect(visibleAsB[0]?.id).toBe(uB.id);
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: [uA.id, uB.id] } } });
      await prisma.tenant.deleteMany({ where: { id: { in: [tA.id, tB.id] } } });
    }
  });

  it('delivary_app role exists with NOSUPERUSER NOBYPASSRLS', async () => {
    const rows = await prisma.$queryRawUnsafe<
      { rolname: string; rolsuper: boolean; rolbypassrls: boolean }[]
    >(`SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'delivary_app'`);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.rolsuper).toBe(false);
    expect(rows[0]?.rolbypassrls).toBe(false);
  });

  it('FORCE RLS is enabled on every multi-tenant table (forcerowsecurity = t)', async () => {
    const expected = [
      'device_tokens',
      'otp_challenges',
      'refresh_tokens',
      'tenant_invoices',
      'tenant_subscriptions',
      'tenant_usage',
      'users',
    ];
    const rows = await prisma.$queryRawUnsafe<{ relname: string; relforcerowsecurity: boolean }[]>(
      `SELECT relname, relforcerowsecurity
         FROM pg_class
         WHERE relname = ANY($1::text[])
         ORDER BY relname`,
      expected,
    );
    expect(rows.map((r) => r.relname)).toEqual(expected);
    expect(rows.every((r) => r.relforcerowsecurity === true)).toBe(true);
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

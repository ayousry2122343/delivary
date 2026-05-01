import { Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import { PrismaService } from './prisma.service';
import { buildTenantAwareExtension } from './tenant-aware.extension';

/**
 * Tenant ids are CUIDs (alphanumeric, with `_`/`-`). We validate before
 * splicing into a SET LOCAL statement to prevent any chance of injection.
 */
const TENANT_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

@Injectable()
export class TenantAwarePrismaService implements OnModuleInit {
  private extended!: ReturnType<PrismaService['$extends']>;

  constructor(
    private readonly base: PrismaService,
    private readonly cls: ClsService,
  ) {}

  onModuleInit() {
    this.extended = this.base.$extends(buildTenantAwareExtension(this.cls));
  }

  /** Returns the tenant-aware Prisma client for use in queries. */
  get client() {
    return this.extended;
  }

  /**
   * Run a callback inside an interactive transaction with `app.tenant_id`
   * set for the duration. This is the only path that activates Postgres
   * RLS policies — the `SET LOCAL` is scoped to the transaction so it
   * never leaks across connection-pool checkouts.
   *
   * Use this wrapper for any operation where DB-layer isolation matters
   * (multi-tenant reports, security-sensitive joins, anything where an
   * application-layer bug must not be able to cross tenants).
   */
  async runWithTenantContext<T>(
    tenantId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (!TENANT_ID_PATTERN.test(tenantId)) {
      throw new Error(`Invalid tenantId format: ${tenantId}`);
    }
    return this.base.$transaction(async (tx) => {
      // Cannot use parameterized SET LOCAL; we sanitize via TENANT_ID_PATTERN above.
      // Downgrade to the non-superuser app role so FORCE RLS actually enforces.
      // SET LOCAL is scoped to this transaction and reverts when it commits/rolls back.
      await tx.$executeRawUnsafe(`SET LOCAL ROLE delivary_app`);
      await tx.$executeRawUnsafe(`SET LOCAL app.tenant_id = '${tenantId}'`);
      return fn(tx);
    });
  }
}

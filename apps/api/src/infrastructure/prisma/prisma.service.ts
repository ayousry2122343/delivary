import { Injectable, OnModuleInit, OnModuleDestroy, Logger, Inject, Optional } from '@nestjs/common';
import { PrismaClient, AuditAction } from '@prisma/client';
import { TenantContextService } from '../cls/tenant-context.service';

const SKIP_MODELS = new Set(['AuditLog']);

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor(
    @Optional() @Inject(TenantContextService)
    private readonly tenantCtx?: TenantContextService,
  ) {
    super();
  }

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Prisma connected to database');
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      this.logger.error('Database health check failed', error);
      return false;
    }
  }

  logAudit(entityType: string, action: AuditAction, entityId: string): void {
    if (SKIP_MODELS.has(entityType)) return;

    try {
      const tenantId = this.tenantCtx?.getTenantId() ?? null;
      const performedBy = this.tenantCtx?.getUserId() ?? null;
      const ipAddress = this.tenantCtx?.getIpAddress() ?? null;
      const userAgent = this.tenantCtx?.getUserAgent() ?? null;

      this.auditLog
        .create({
          data: {
            tenantId,
            entityType,
            entityId,
            action,
            performedBy,
            ipAddress,
            userAgent,
          },
        })
        .catch((err: Error) => {
          this.logger.warn(`Audit log write failed: ${err.message}`);
        });
    } catch {
      // Never block business operations for audit failures
    }
  }
}

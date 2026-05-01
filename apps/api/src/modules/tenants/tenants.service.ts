import { Injectable, Logger } from '@nestjs/common';
import type { Tenant } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';

@Injectable()
export class TenantsService {
  private readonly logger = new Logger(TenantsService.name);
  private readonly CACHE_TTL = 300; // 5 minutes
  private readonly CACHE_PREFIX = 'tenant:';

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Find tenant by slug (or custom domain). Checks Redis cache first, falls back to DB.
   * Returns null if not found.
   */
  async findBySlugOrDomain(slugOrDomain: string): Promise<Tenant | null> {
    const cacheKey = `${this.CACHE_PREFIX}${slugOrDomain}`;
    const cached = await this.redis.client.get(cacheKey);
    if (cached) {
      return JSON.parse(cached, this.dateReviver) as Tenant;
    }
    const tenant = await this.prisma.tenant.findFirst({
      where: {
        OR: [{ slug: slugOrDomain }, { customDomain: slugOrDomain }],
        deletedAt: null,
      },
    });
    if (tenant) {
      await this.redis.client.set(cacheKey, JSON.stringify(tenant), 'EX', this.CACHE_TTL);
    }
    return tenant;
  }

  /**
   * Invalidate cache for a tenant (call after tenant updates).
   */
  async invalidateCache(slugOrDomain: string): Promise<void> {
    await this.redis.client.del(`${this.CACHE_PREFIX}${slugOrDomain}`);
  }

  /**
   * Check if tenant is active and subscription not expired.
   * Returns reason string if not, or null if active.
   */
  async checkActiveStatus(tenantId: string): Promise<{ active: boolean; reason?: string }> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { subscription: true },
    });
    if (!tenant) return { active: false, reason: 'Tenant not found' };
    if (tenant.deletedAt) return { active: false, reason: 'Tenant deleted' };
    if (tenant.status === 'SUSPENDED') return { active: false, reason: 'Tenant suspended' };
    if (tenant.status === 'CANCELLED') return { active: false, reason: 'Tenant cancelled' };
    const sub = tenant.subscription;
    if (sub) {
      if (sub.status === 'EXPIRED' || sub.status === 'CANCELLED') {
        return { active: false, reason: 'Subscription expired or cancelled' };
      }
      if (sub.currentPeriodEnd < new Date()) {
        return { active: false, reason: 'Subscription period ended' };
      }
    }
    return { active: true };
  }

  /**
   * Date-aware JSON reviver for cache deserialization.
   */
  private dateReviver(_key: string, value: unknown): unknown {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) {
      return new Date(value);
    }
    return value;
  }
}

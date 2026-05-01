import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { ClsService } from 'nestjs-cls';
import { TenantsService } from './tenants.service';

const RESERVED_SUBDOMAINS = ['www', 'api', 'admin', 'app'];

@Injectable()
export class TenantResolverMiddleware implements NestMiddleware {
  private readonly logger = new Logger(TenantResolverMiddleware.name);

  constructor(
    private readonly tenants: TenantsService,
    private readonly cls: ClsService,
  ) {}

  async use(req: Request, _res: Response, next: NextFunction): Promise<void> {
    let identifier: string | null = null;

    // 1. Try X-Tenant-Slug header first (mobile apps, dev convenience)
    const headerSlug = req.headers['x-tenant-slug'];
    if (headerSlug && typeof headerSlug === 'string') {
      identifier = headerSlug;
    }

    const host = req.hostname ?? '';

    // 2. Try subdomain extraction (e.g., acme.delivary.com → acme)
    if (!identifier) {
      identifier = this.extractSubdomain(host);
    }

    // 3. Fall back to treating the full host as a custom-domain identifier
    //    (skip for localhost and bare IPs).
    if (!identifier && host && host !== 'localhost' && !/^[\d.]+$/.test(host)) {
      identifier = host;
    }

    if (identifier) {
      const tenant = await this.tenants.findBySlugOrDomain(identifier);
      if (tenant) {
        (req as Request & { tenantId?: string; tenant?: unknown }).tenantId = tenant.id;
        (req as Request & { tenantId?: string; tenant?: unknown }).tenant = tenant;
        if (this.cls.isActive()) {
          this.cls.set('tenantId', tenant.id);
          this.cls.set('tenant', { id: tenant.id, slug: tenant.slug });
        }
        this.logger.debug(`Resolved tenant: ${tenant.slug} (id=${tenant.id})`);
      } else {
        this.logger.debug(`No tenant found for identifier: ${identifier}`);
      }
    }

    next();
  }

  /**
   * Extract subdomain from a host. Returns null for: localhost, IPs, single-segment hosts,
   * or when the leading subdomain matches RESERVED_SUBDOMAINS.
   */
  private extractSubdomain(host: string): string | null {
    if (!host) return null;
    if (host === 'localhost' || /^[\d.]+$/.test(host)) return null;
    const parts = host.split('.');
    if (parts.length < 3) return null; // single domain, no subdomain
    const sub = parts[0];
    if (RESERVED_SUBDOMAINS.includes(sub)) return null;
    return sub;
  }
}

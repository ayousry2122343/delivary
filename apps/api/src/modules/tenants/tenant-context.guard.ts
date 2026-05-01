import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { SKIP_TENANT_CONTEXT_KEY } from '../../common/decorators/skip-tenant-context.decorator';
import { TenantsService } from './tenants.service';
import {
  TenantInactiveException,
  TenantNotFoundException,
} from './tenant.exceptions';

@Injectable()
export class TenantContextGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenants: TenantsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Skip for @Public routes
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    // Skip for routes marked @SkipTenantContext (e.g., platform super-admin endpoints)
    const skipTenant = this.reflector.getAllAndOverride<boolean>(SKIP_TENANT_CONTEXT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skipTenant) return true;

    const request = context.switchToHttp().getRequest<{ tenantId?: string }>();
    const tenantId = request.tenantId;
    if (!tenantId) throw new TenantNotFoundException();

    const status = await this.tenants.checkActiveStatus(tenantId);
    if (!status.active) throw new TenantInactiveException(status.reason ?? 'Tenant inactive');

    return true;
  }
}

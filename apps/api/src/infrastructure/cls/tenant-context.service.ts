import { Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';

export interface TenantContextSnapshot {
  id: string;
  slug: string;
}

@Injectable()
export class TenantContextService {
  constructor(private readonly cls: ClsService) {}

  getTenantId(): string | null {
    return this.cls.get('tenantId') ?? null;
  }

  getTenant(): TenantContextSnapshot | null {
    return this.cls.get('tenant') ?? null;
  }

  /** For use in tests or platform-super-admin endpoints that bypass tenant context. */
  runWithTenant<T>(tenantId: string, fn: () => T): T {
    return this.cls.run(() => {
      this.cls.set('tenantId', tenantId);
      return fn();
    }) as T;
  }
}

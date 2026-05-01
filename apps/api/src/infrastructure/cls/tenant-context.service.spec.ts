import { describe, it, expect, beforeEach } from 'vitest';
import { ClsServiceManager, ClsService } from 'nestjs-cls';
import { TenantContextService } from './tenant-context.service';

describe('TenantContextService', () => {
  let cls: ClsService;
  let svc: TenantContextService;

  beforeEach(() => {
    cls = ClsServiceManager.getClsService();
    svc = new TenantContextService(cls);
  });

  it('getTenantId returns null outside CLS context', () => {
    cls.run(() => {
      expect(svc.getTenantId()).toBeNull();
    });
  });

  it('getTenantId returns the value set in CLS', () => {
    cls.run(() => {
      cls.set('tenantId', 'tenant-abc');
      expect(svc.getTenantId()).toBe('tenant-abc');
    });
  });

  it('runWithTenant scopes the tenantId for the callback', () => {
    const result = svc.runWithTenant('tenant-xyz', () => {
      return svc.getTenantId();
    });
    expect(result).toBe('tenant-xyz');
  });

  it('getTenant returns the tenant snapshot from CLS', () => {
    cls.run(() => {
      cls.set('tenant', { id: 't1', slug: 'demo' });
      expect(svc.getTenant()).toEqual({ id: 't1', slug: 'demo' });
    });
  });
});

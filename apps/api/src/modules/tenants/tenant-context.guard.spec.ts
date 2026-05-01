import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { TenantContextGuard } from './tenant-context.guard';
import {
  TenantNotFoundException,
  TenantInactiveException,
} from './tenant.exceptions';
import type { TenantsService } from './tenants.service';

function makeContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => () => undefined,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

describe('TenantContextGuard', () => {
  let guard: TenantContextGuard;
  let reflector: { getAllAndOverride: ReturnType<typeof vi.fn> };
  let tenantsService: { checkActiveStatus: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    reflector = { getAllAndOverride: vi.fn() };
    tenantsService = { checkActiveStatus: vi.fn() };
    guard = new TenantContextGuard(
      reflector as unknown as Reflector,
      tenantsService as unknown as TenantsService,
    );
  });

  it('Public route → returns true (skips check)', async () => {
    // First lookup is IS_PUBLIC_KEY, second is skipTenantContext
    reflector.getAllAndOverride.mockReturnValueOnce(true).mockReturnValueOnce(false);
    const ctx = makeContext({});
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('SkipTenantContext route → returns true', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(false).mockReturnValueOnce(true);
    const ctx = makeContext({});
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('No tenantId on request → throws TenantNotFoundException', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const ctx = makeContext({});
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(TenantNotFoundException);
  });

  it('tenantId on request, tenant active → returns true', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    tenantsService.checkActiveStatus.mockResolvedValue({ active: true });
    const ctx = makeContext({ tenantId: 'tenant-1' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(tenantsService.checkActiveStatus).toHaveBeenCalledWith('tenant-1');
  });

  it('tenantId on request, tenant SUSPENDED → throws TenantInactiveException', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    tenantsService.checkActiveStatus.mockResolvedValue({
      active: false,
      reason: 'Tenant suspended',
    });
    const ctx = makeContext({ tenantId: 'tenant-1' });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(TenantInactiveException);
  });
});

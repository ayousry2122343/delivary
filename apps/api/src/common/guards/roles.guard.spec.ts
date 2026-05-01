import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@delivary/shared-types';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from '../decorators/roles.decorator';

function makeContext(user: { role?: UserRole } | undefined): ExecutionContext {
  return {
    getHandler: vi.fn(() => () => undefined),
    getClass: vi.fn(() => class {}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
      getResponse: () => ({}),
      getNext: () => ({}),
    }),
    getArgs: () => [],
    getArgByIndex: () => undefined,
    switchToRpc: () => ({}) as never,
    switchToWs: () => ({}) as never,
    getType: () => 'http' as never,
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('returns true when no roles are required', () => {
    const ctx = makeContext({ role: UserRole.CUSTOMER });
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('returns true when user role matches one of the required roles', () => {
    const ctx = makeContext({ role: UserRole.TENANT_ADMIN });
    vi.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => {
      if (key === ROLES_KEY) return [UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN];
      return undefined;
    });

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws ForbiddenException when user role does not match', () => {
    const ctx = makeContext({ role: UserRole.CUSTOMER });
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.TENANT_ADMIN]);

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    expect(() => guard.canActivate(ctx)).toThrow('Insufficient role');
  });

  it('throws ForbiddenException when no user is on the request', () => {
    const ctx = makeContext(undefined);
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.TENANT_ADMIN]);

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});

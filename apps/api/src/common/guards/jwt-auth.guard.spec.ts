import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

function makeContext(): ExecutionContext {
  return {
    getHandler: vi.fn(() => () => undefined),
    getClass: vi.fn(() => class {}),
    switchToHttp: () => ({
      getRequest: () => ({ headers: {} }),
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

describe('JwtAuthGuard', () => {
  let reflector: Reflector;
  let guard: JwtAuthGuard;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new JwtAuthGuard(reflector);
  });

  it('returns true when handler has @Public metadata', () => {
    const ctx = makeContext();
    vi.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => {
      if (key === IS_PUBLIC_KEY) return true;
      return undefined;
    });

    const result = guard.canActivate(ctx);
    expect(result).toBe(true);
  });

  it('returns true when class has @Public metadata', () => {
    const ctx = makeContext();
    // getAllAndOverride returns true regardless (simulating class-level)
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);

    const result = guard.canActivate(ctx);
    expect(result).toBe(true);
  });

  it('delegates to super.canActivate when @Public is not set', () => {
    const ctx = makeContext();
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);

    // Spy on the prototype's super (AuthGuard) canActivate
    const proto = Object.getPrototypeOf(Object.getPrototypeOf(guard));
    const superSpy = vi.spyOn(proto, 'canActivate').mockReturnValue(true);

    const result = guard.canActivate(ctx);
    expect(superSpy).toHaveBeenCalledWith(ctx);
    expect(result).toBe(true);
  });
});

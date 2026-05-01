import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CallHandler, ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of, throwError } from 'rxjs';
import { IdempotencyInterceptor } from './idempotency.interceptor';
import type { RedisService } from '../../infrastructure/redis/redis.service';

interface MockRequest {
  method: string;
  headers: Record<string, string | undefined>;
  tenantId?: string;
  user?: { id?: string };
}

interface MockResponse {
  statusCode: number;
  status: ReturnType<typeof vi.fn>;
}

function makeContext(req: MockRequest, res: MockResponse): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
      getNext: () => ({}),
    }),
    getHandler: () => () => undefined,
    getClass: () => class {},
    getArgs: () => [],
    getArgByIndex: () => undefined,
    switchToRpc: () => ({}) as never,
    switchToWs: () => ({}) as never,
    getType: () => 'http' as never,
  } as unknown as ExecutionContext;
}

function makeRedisMock() {
  const get = vi.fn();
  const set = vi.fn();
  const redis = {
    client: { get, set },
  } as unknown as RedisService;
  return { redis, get, set };
}

describe('IdempotencyInterceptor', () => {
  let interceptor: IdempotencyInterceptor;
  let redisMock: ReturnType<typeof makeRedisMock>;

  beforeEach(() => {
    redisMock = makeRedisMock();
    interceptor = new IdempotencyInterceptor(redisMock.redis);
  });

  it('skips idempotency for GET requests', async () => {
    const req: MockRequest = { method: 'GET', headers: { 'x-idempotency-key': 'k1' } };
    const res: MockResponse = { statusCode: 200, status: vi.fn() };
    const ctx = makeContext(req, res);
    const next: CallHandler = { handle: vi.fn(() => of({ ok: true })) };

    const result$ = await interceptor.intercept(ctx, next);
    const value = await firstValueFrom(result$);

    expect(value).toEqual({ ok: true });
    expect(next.handle).toHaveBeenCalledOnce();
    expect(redisMock.get).not.toHaveBeenCalled();
  });

  it('passes through POST without X-Idempotency-Key header', async () => {
    const req: MockRequest = { method: 'POST', headers: {} };
    const res: MockResponse = { statusCode: 200, status: vi.fn() };
    const ctx = makeContext(req, res);
    const next: CallHandler = { handle: vi.fn(() => of({ ok: true })) };

    const result$ = await interceptor.intercept(ctx, next);
    const value = await firstValueFrom(result$);

    expect(value).toEqual({ ok: true });
    expect(next.handle).toHaveBeenCalledOnce();
    expect(redisMock.get).not.toHaveBeenCalled();
  });

  it('caches the result on successful POST with idempotency header', async () => {
    const req: MockRequest = {
      method: 'POST',
      headers: { 'x-idempotency-key': 'abc' },
      tenantId: 't1',
      user: { id: 'u1' },
    };
    const res: MockResponse = { statusCode: 201, status: vi.fn() };
    const ctx = makeContext(req, res);
    redisMock.get.mockResolvedValue(null);
    redisMock.set.mockResolvedValue('OK');
    const next: CallHandler = { handle: vi.fn(() => of({ created: true })) };

    const result$ = await interceptor.intercept(ctx, next);
    const value = await firstValueFrom(result$);

    expect(value).toEqual({ created: true });
    expect(redisMock.get).toHaveBeenCalledWith('idempotency:t1:u1:abc');
    expect(redisMock.set).toHaveBeenCalledWith(
      'idempotency:t1:u1:abc',
      JSON.stringify({ status: 201, body: { created: true } }),
      'EX',
      24 * 60 * 60,
    );
  });

  it('returns the cached body on cache hit without invoking handler', async () => {
    const req: MockRequest = {
      method: 'POST',
      headers: { 'x-idempotency-key': 'abc' },
      tenantId: 't1',
      user: { id: 'u1' },
    };
    const res: MockResponse = { statusCode: 200, status: vi.fn() };
    const ctx = makeContext(req, res);
    redisMock.get.mockResolvedValue(
      JSON.stringify({ status: 201, body: { cached: true } }),
    );
    const next: CallHandler = { handle: vi.fn(() => of({ should_not_run: true })) };

    const result$ = await interceptor.intercept(ctx, next);
    const value = await firstValueFrom(result$);

    expect(value).toEqual({ cached: true });
    expect(next.handle).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('does not cache the response when status is 4xx/5xx', async () => {
    const req: MockRequest = {
      method: 'POST',
      headers: { 'x-idempotency-key': 'abc' },
      tenantId: 't1',
      user: { id: 'u1' },
    };
    const res: MockResponse = { statusCode: 422, status: vi.fn() };
    const ctx = makeContext(req, res);
    redisMock.get.mockResolvedValue(null);
    const next: CallHandler = { handle: vi.fn(() => of({ failed: true })) };

    const result$ = await interceptor.intercept(ctx, next);
    const value = await firstValueFrom(result$);

    expect(value).toEqual({ failed: true });
    expect(redisMock.set).not.toHaveBeenCalled();
  });

  it('does not cache when the handler errors', async () => {
    const req: MockRequest = {
      method: 'POST',
      headers: { 'x-idempotency-key': 'abc' },
      tenantId: 't1',
      user: { id: 'u1' },
    };
    const res: MockResponse = { statusCode: 200, status: vi.fn() };
    const ctx = makeContext(req, res);
    redisMock.get.mockResolvedValue(null);
    const next: CallHandler = {
      handle: vi.fn(() => throwError(() => new Error('boom'))),
    };

    const result$ = await interceptor.intercept(ctx, next);
    await expect(firstValueFrom(result$)).rejects.toThrow('boom');
    expect(redisMock.set).not.toHaveBeenCalled();
  });

  it('uses anon/no-tenant fallbacks when context fields are missing', async () => {
    const req: MockRequest = {
      method: 'PUT',
      headers: { 'x-idempotency-key': 'k' },
    };
    const res: MockResponse = { statusCode: 200, status: vi.fn() };
    const ctx = makeContext(req, res);
    redisMock.get.mockResolvedValue(null);
    redisMock.set.mockResolvedValue('OK');
    const next: CallHandler = { handle: vi.fn(() => of({ ok: true })) };

    const result$ = await interceptor.intercept(ctx, next);
    await firstValueFrom(result$);

    expect(redisMock.get).toHaveBeenCalledWith('idempotency:no-tenant:anon:k');
  });
});

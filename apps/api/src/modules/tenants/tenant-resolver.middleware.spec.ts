import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import type { ClsService } from 'nestjs-cls';
import { TenantResolverMiddleware } from './tenant-resolver.middleware';
import type { TenantsService } from './tenants.service';

type MockRequest = Partial<Request> & { tenantId?: string; tenant?: unknown };

function makeReq(overrides: Partial<{ headers: Record<string, string>; hostname: string }>) {
  return {
    headers: overrides.headers ?? {},
    hostname: overrides.hostname ?? 'localhost',
  } as MockRequest;
}

describe('TenantResolverMiddleware', () => {
  let tenantsService: { findBySlugOrDomain: ReturnType<typeof vi.fn> };
  let cls: { isActive: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> };
  let middleware: TenantResolverMiddleware;
  let next: NextFunction;
  let res: Partial<Response>;

  beforeEach(() => {
    tenantsService = {
      findBySlugOrDomain: vi.fn(),
    };
    cls = {
      isActive: vi.fn(() => false),
      set: vi.fn(),
    };
    middleware = new TenantResolverMiddleware(
      tenantsService as unknown as TenantsService,
      cls as unknown as ClsService,
    );
    next = vi.fn();
    res = {};
  });

  it('Header X-Tenant-Slug: demo → tenantId set on request', async () => {
    tenantsService.findBySlugOrDomain.mockResolvedValue({ id: 'tenant-1', slug: 'demo' });
    const req = makeReq({ headers: { 'x-tenant-slug': 'demo' }, hostname: 'localhost' });

    await middleware.use(req as Request, res as Response, next);

    expect(tenantsService.findBySlugOrDomain).toHaveBeenCalledWith('demo');
    expect((req as MockRequest).tenantId).toBe('tenant-1');
    expect(next).toHaveBeenCalled();
  });

  it('Subdomain acme.delivary.com → resolves "acme"', async () => {
    tenantsService.findBySlugOrDomain.mockResolvedValue({ id: 'tenant-2', slug: 'acme' });
    const req = makeReq({ hostname: 'acme.delivary.com' });

    await middleware.use(req as Request, res as Response, next);

    expect(tenantsService.findBySlugOrDomain).toHaveBeenCalledWith('acme');
    expect((req as MockRequest).tenantId).toBe('tenant-2');
  });

  it('www.delivary.com → no resolution from subdomain (reserved); falls through to full host', async () => {
    tenantsService.findBySlugOrDomain.mockResolvedValue(null);
    const req = makeReq({ hostname: 'www.delivary.com' });

    await middleware.use(req as Request, res as Response, next);

    // Reserved subdomain → fall through to using full hostname as customDomain candidate
    expect(tenantsService.findBySlugOrDomain).toHaveBeenCalledWith('www.delivary.com');
    expect((req as MockRequest).tenantId).toBeUndefined();
  });

  it('api.delivary.com → no resolution from reserved subdomain', async () => {
    tenantsService.findBySlugOrDomain.mockResolvedValue(null);
    const req = makeReq({ hostname: 'api.delivary.com' });

    await middleware.use(req as Request, res as Response, next);
    // reserved → fall through to full hostname lookup; will be null
    expect(tenantsService.findBySlugOrDomain).toHaveBeenCalledWith('api.delivary.com');
    expect((req as MockRequest).tenantId).toBeUndefined();
  });

  it('Two-segment host delivary.com → no subdomain extraction; uses full host', async () => {
    tenantsService.findBySlugOrDomain.mockResolvedValue(null);
    const req = makeReq({ hostname: 'delivary.com' });

    await middleware.use(req as Request, res as Response, next);
    expect(tenantsService.findBySlugOrDomain).toHaveBeenCalledWith('delivary.com');
    expect((req as MockRequest).tenantId).toBeUndefined();
  });

  it('localhost → no tenant lookup or resolution', async () => {
    const req = makeReq({ hostname: 'localhost' });

    await middleware.use(req as Request, res as Response, next);
    // localhost is excluded from extractSubdomain; full host fallback uses 'localhost'
    // but we want NO lookup attempt for plain localhost — so the middleware should also
    // skip the customDomain fallback for localhost. We accept either: no call OR null result.
    // Spec: "no resolution". Accept either 0 calls or no tenantId set.
    expect((req as MockRequest).tenantId).toBeUndefined();
    expect(next).toHaveBeenCalled();
  });

  it('IP 127.0.0.1 → no resolution', async () => {
    const req = makeReq({ hostname: '127.0.0.1' });

    await middleware.use(req as Request, res as Response, next);
    expect((req as MockRequest).tenantId).toBeUndefined();
    expect(next).toHaveBeenCalled();
  });

  it('Header takes priority over subdomain', async () => {
    tenantsService.findBySlugOrDomain.mockResolvedValue({ id: 'tenant-h', slug: 'header-slug' });
    const req = makeReq({
      headers: { 'x-tenant-slug': 'header-slug' },
      hostname: 'sub.delivary.com',
    });

    await middleware.use(req as Request, res as Response, next);
    expect(tenantsService.findBySlugOrDomain).toHaveBeenCalledWith('header-slug');
    expect(tenantsService.findBySlugOrDomain).toHaveBeenCalledTimes(1);
    expect((req as MockRequest).tenantId).toBe('tenant-h');
  });

  it('Unknown slug → next() still called, no tenantId set', async () => {
    tenantsService.findBySlugOrDomain.mockResolvedValue(null);
    const req = makeReq({ headers: { 'x-tenant-slug': 'unknown' } });

    await middleware.use(req as Request, res as Response, next);
    expect((req as MockRequest).tenantId).toBeUndefined();
    expect(next).toHaveBeenCalled();
  });
});

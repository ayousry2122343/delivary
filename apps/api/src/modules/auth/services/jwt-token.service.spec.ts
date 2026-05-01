import { Test } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { describe, it, expect, beforeAll } from 'vitest';
import { JwtTokenService } from './jwt-token.service';

const ACCESS_SECRET = 'test_access_secret_at_least_32_chars_long_xxxx';
const REFRESH_SECRET = 'test_refresh_secret_at_least_32_chars_long_xx';

describe('JwtTokenService', () => {
  let service: JwtTokenService;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = ACCESS_SECRET;
    process.env.JWT_REFRESH_SECRET = REFRESH_SECRET;
    process.env.JWT_ACCESS_TTL = '900';
    process.env.JWT_REFRESH_TTL = '2592000';

    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: ACCESS_SECRET })],
      providers: [JwtTokenService],
    }).compile();

    service = module.get<JwtTokenService>(JwtTokenService);
  });

  it('signAccessToken produces a token that verifyAccess can decode', async () => {
    const token = await service.signAccessToken({
      sub: 'user_1',
      tenantId: 'tenant_1',
      role: 'CUSTOMER',
      clientApp: 'customer-mobile',
    });
    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(3);

    const payload = await service.verifyAccess(token);
    expect(payload.sub).toBe('user_1');
    expect(payload.tenantId).toBe('tenant_1');
    expect(payload.role).toBe('CUSTOMER');
    expect(payload.clientApp).toBe('customer-mobile');
  });

  it('signRefreshToken produces a token that verifyRefresh can decode', async () => {
    const token = await service.signRefreshToken({
      sub: 'user_1',
      tenantId: null,
      clientApp: 'customer-mobile',
      jti: 'rt_123',
    });
    const payload = await service.verifyRefresh(token);
    expect(payload.sub).toBe('user_1');
    expect(payload.jti).toBe('rt_123');
    expect(payload.tenantId).toBeNull();
  });

  it('verifyAccess on a tampered token throws', async () => {
    const token = await service.signAccessToken({
      sub: 'user_1',
      tenantId: 'tenant_1',
      role: 'CUSTOMER',
      clientApp: 'customer-mobile',
    });
    const tampered = token.slice(0, -2) + 'xx';
    await expect(service.verifyAccess(tampered)).rejects.toBeTruthy();
  });

  it('verifyRefresh on an access-secret-signed token throws', async () => {
    // Cross-secret tokens should not validate against the refresh secret.
    const accessToken = await service.signAccessToken({
      sub: 'user_1',
      tenantId: null,
      role: 'CUSTOMER',
      clientApp: 'customer-mobile',
    });
    await expect(service.verifyRefresh(accessToken)).rejects.toBeTruthy();
  });

  it('exposes accessTtl seconds via getter', () => {
    expect(service.accessTtlSeconds).toBe(900);
  });

  it('JwtService is wired (sanity)', async () => {
    const jwt = (service as unknown as { jwt: JwtService }).jwt;
    expect(jwt).toBeDefined();
  });
});

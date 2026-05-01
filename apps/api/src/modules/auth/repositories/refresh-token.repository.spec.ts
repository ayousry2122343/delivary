import { Test } from '@nestjs/testing';
import { JwtModule } from '@nestjs/jwt';
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { TenantPlanTier, TenantStatus, UserRole, UserStatus } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { JwtTokenService } from '../services/jwt-token.service';
import { RefreshTokenRepository } from './refresh-token.repository';

const ACCESS_SECRET = 'test_access_secret_for_repo_at_least_32_chars';
const REFRESH_SECRET = 'test_refresh_secret_for_repo_at_least_32_chars';
const TENANT_SLUG = 'rt-repo-tenant';
const PHONE_PREFIX = '+201888200';

describe('RefreshTokenRepository (integration)', () => {
  let prisma: PrismaService;
  let jwt: JwtTokenService;
  let repo: RefreshTokenRepository;
  let tenantId: string;
  const userIds: string[] = [];

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= ACCESS_SECRET;
    process.env.JWT_REFRESH_SECRET ??= REFRESH_SECRET;
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: ACCESS_SECRET })],
      providers: [PrismaService, JwtTokenService, RefreshTokenRepository],
    }).compile();

    prisma = module.get(PrismaService);
    jwt = module.get(JwtTokenService);
    repo = module.get(RefreshTokenRepository);

    await prisma.$connect();
    const tenant = await prisma.tenant.upsert({
      where: { slug: TENANT_SLUG },
      update: {},
      create: {
        slug: TENANT_SLUG,
        name: 'RT Repo Tenant',
        status: TenantStatus.TRIAL,
        planTier: TenantPlanTier.STARTER,
      },
    });
    tenantId = tenant.id;
  });

  afterAll(async () => {
    if (userIds.length > 0) {
      await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.tenant.deleteMany({ where: { slug: TENANT_SLUG } });
    await prisma.$disconnect();
  });

  let counter = 0;
  async function newUser(): Promise<string> {
    counter += 1;
    const phone = `${PHONE_PREFIX}${String(counter).padStart(3, '0')}`;
    const u = await prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        phone,
        phoneVerified: true,
        status: UserStatus.ACTIVE,
      },
    });
    userIds.push(u.id);
    return u.id;
  }

  beforeEach(() => {
    // each test creates its own user(s) — keep them isolated
  });

  it('create stores a row with a hashed token (hash != plain)', async () => {
    const userId = await newUser();
    const plain = 'plain-token-value-1';
    const expiresAt = jwt.refreshExpiryDate();

    const { id } = await repo.create({
      tenantId,
      userId,
      plainToken: plain,
      clientApp: 'customer-mobile',
      ipAddress: '127.0.0.1',
      userAgent: 'unit-test',
      expiresAt,
    });

    expect(id).toBeTruthy();
    const row = await prisma.refreshToken.findUniqueOrThrow({ where: { id } });
    expect(row.tokenHash).not.toBe(plain);
    expect(row.tokenHash.startsWith('$2')).toBe(true);
    expect(row.expiresAt.getTime()).toBe(expiresAt.getTime());
    expect(row.clientApp).toBe('customer-mobile');
  });

  it('findValidById returns the row when token matches and not expired/revoked', async () => {
    const userId = await newUser();
    const plain = 'plain-token-value-valid';
    const { id } = await repo.create({
      tenantId,
      userId,
      plainToken: plain,
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });

    const found = await repo.findValidById(id, plain);
    expect(found).not.toBeNull();
    expect(found!.id).toBe(id);
  });

  it('findValidById returns null when plain token does not match the hash', async () => {
    const userId = await newUser();
    const plain = 'plain-token-mismatch-orig';
    const { id } = await repo.create({
      tenantId,
      userId,
      plainToken: plain,
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });

    const found = await repo.findValidById(id, 'wrong-plain');
    expect(found).toBeNull();
  });

  it('findValidById returns null when row is expired', async () => {
    const userId = await newUser();
    const plain = 'plain-token-expired';
    const { id } = await repo.create({
      tenantId,
      userId,
      plainToken: plain,
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });
    await prisma.refreshToken.update({
      where: { id },
      data: { expiresAt: new Date(0) },
    });

    const found = await repo.findValidById(id, plain);
    expect(found).toBeNull();
  });

  it('findValidById returns null when row is revoked', async () => {
    const userId = await newUser();
    const plain = 'plain-token-revoked';
    const { id } = await repo.create({
      tenantId,
      userId,
      plainToken: plain,
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });
    await repo.revoke(id);

    const found = await repo.findValidById(id, plain);
    expect(found).toBeNull();
  });

  it('revoke sets revokedAt timestamp', async () => {
    const userId = await newUser();
    const plain = 'plain-token-revoke';
    const { id } = await repo.create({
      tenantId,
      userId,
      plainToken: plain,
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });
    await repo.revoke(id);
    const row = await prisma.refreshToken.findUniqueOrThrow({ where: { id } });
    expect(row.revokedAt).not.toBeNull();
  });

  it('revoke is idempotent — calling twice does not throw or change revokedAt', async () => {
    const userId = await newUser();
    const plain = 'plain-token-idempotent';
    const { id } = await repo.create({
      tenantId,
      userId,
      plainToken: plain,
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });
    await repo.revoke(id);
    const first = await prisma.refreshToken.findUniqueOrThrow({ where: { id } });

    await expect(repo.revoke(id)).resolves.not.toThrow();
    const second = await prisma.refreshToken.findUniqueOrThrow({ where: { id } });
    expect(second.revokedAt!.getTime()).toBe(first.revokedAt!.getTime());
  });

  it('revokeAllForUser revokes all active tokens and returns count', async () => {
    const userId = await newUser();
    await repo.create({
      tenantId,
      userId,
      plainToken: 'p1',
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });
    await repo.create({
      tenantId,
      userId,
      plainToken: 'p2',
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });
    // Already-revoked one should not be counted
    const { id: revokedId } = await repo.create({
      tenantId,
      userId,
      plainToken: 'p3',
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });
    await repo.revoke(revokedId);

    const count = await repo.revokeAllForUser(tenantId, userId);
    expect(count).toBe(2);
    const stillActive = await prisma.refreshToken.count({
      where: { userId, revokedAt: null },
    });
    expect(stillActive).toBe(0);
  });

  it('revokeAllForUser with clientApp filter only revokes matching clientApp', async () => {
    const userId = await newUser();
    await repo.create({
      tenantId,
      userId,
      plainToken: 'pa',
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });
    await repo.create({
      tenantId,
      userId,
      plainToken: 'pb',
      clientApp: 'driver-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });

    const count = await repo.revokeAllForUser(tenantId, userId, 'customer-mobile');
    expect(count).toBe(1);
    const driverActive = await prisma.refreshToken.count({
      where: { userId, clientApp: 'driver-mobile', revokedAt: null },
    });
    expect(driverActive).toBe(1);
  });

  it('rotate revokes old + creates new in a transaction and links via replacedByTokenId', async () => {
    const userId = await newUser();
    const oldPlain = 'old-plain';
    const { id: oldId } = await repo.create({
      tenantId,
      userId,
      plainToken: oldPlain,
      clientApp: 'customer-mobile',
      expiresAt: jwt.refreshExpiryDate(),
    });

    const { id: newId } = await repo.rotate({
      oldTokenId: oldId,
      tenantId,
      userId,
      newPlainToken: 'new-plain',
      clientApp: 'customer-mobile',
      ipAddress: '10.0.0.1',
      userAgent: 'rotation-test',
      expiresAt: jwt.refreshExpiryDate(),
    });

    const oldRow = await prisma.refreshToken.findUniqueOrThrow({ where: { id: oldId } });
    const newRow = await prisma.refreshToken.findUniqueOrThrow({ where: { id: newId } });
    expect(oldRow.revokedAt).not.toBeNull();
    expect(oldRow.replacedByTokenId).toBe(newId);
    expect(newRow.revokedAt).toBeNull();
    expect(newRow.userId).toBe(userId);
  });
});

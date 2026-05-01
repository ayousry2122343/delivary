import { Injectable } from '@nestjs/common';
import { RefreshToken } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { JwtTokenService } from '../services/jwt-token.service';

export interface CreateRefreshTokenInput {
  /** Optional pre-generated id to use as both the row id and the JWT `jti`. */
  id?: string;
  tenantId: string | null;
  userId: string;
  plainToken: string;
  clientApp: string;
  ipAddress?: string;
  userAgent?: string;
  expiresAt: Date;
}

export interface RotateRefreshTokenInput {
  oldTokenId: string;
  /** Optional pre-generated id for the new row (also used as the new JWT `jti`). */
  newTokenId?: string;
  tenantId: string | null;
  userId: string;
  newPlainToken: string;
  clientApp: string;
  ipAddress?: string;
  userAgent?: string;
  expiresAt: Date;
}

@Injectable()
export class RefreshTokenRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtTokenService,
  ) {}

  /**
   * Persist a fresh refresh token row. Hashes the plain token internally.
   * Returns the saved record's id (used as `jti` in JWT payloads).
   */
  async create(input: CreateRefreshTokenInput): Promise<{ id: string }> {
    const tokenHash = await this.jwt.hashToken(input.plainToken);
    const row = await this.prisma.refreshToken.create({
      data: {
        ...(input.id ? { id: input.id } : {}),
        tenantId: input.tenantId,
        userId: input.userId,
        tokenHash,
        clientApp: input.clientApp,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        expiresAt: input.expiresAt,
      },
      select: { id: true },
    });
    return row;
  }

  /**
   * Find a non-revoked, non-expired token by id and verify the plain token matches the hash.
   * Returns the row if valid, null otherwise.
   */
  async findValidById(tokenId: string, plainToken: string): Promise<RefreshToken | null> {
    const row = await this.prisma.refreshToken.findUnique({ where: { id: tokenId } });
    if (!row) return null;
    if (row.revokedAt !== null) return null;
    if (row.expiresAt.getTime() <= Date.now()) return null;

    const ok = await this.jwt.compareToken(plainToken, row.tokenHash);
    if (!ok) return null;
    return row;
  }

  /**
   * Revoke a token by id (sets revokedAt = now). Idempotent — already-revoked rows are
   * left untouched.
   */
  async revoke(tokenId: string, replacedByTokenId?: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { id: tokenId, revokedAt: null },
      data: {
        revokedAt: new Date(),
        ...(replacedByTokenId ? { replacedByTokenId } : {}),
      },
    });
  }

  /**
   * Revoke all active (non-revoked) tokens for a (tenantId, userId, [clientApp]).
   * Returns the number of rows revoked.
   */
  async revokeAllForUser(
    tenantId: string | null,
    userId: string,
    clientApp?: string,
  ): Promise<number> {
    const result = await this.prisma.refreshToken.updateMany({
      where: {
        tenantId: tenantId ?? null,
        userId,
        revokedAt: null,
        ...(clientApp ? { clientApp } : {}),
      },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }

  /**
   * Atomic rotation: revoke old token, create new one, link via replacedByTokenId.
   * Returns the new token id.
   */
  async rotate(input: RotateRefreshTokenInput): Promise<{ id: string }> {
    const newHash = await this.jwt.hashToken(input.newPlainToken);

    return this.prisma.$transaction(async (tx) => {
      const newRow = await tx.refreshToken.create({
        data: {
          ...(input.newTokenId ? { id: input.newTokenId } : {}),
          tenantId: input.tenantId,
          userId: input.userId,
          tokenHash: newHash,
          clientApp: input.clientApp,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          expiresAt: input.expiresAt,
        },
        select: { id: true },
      });

      await tx.refreshToken.updateMany({
        where: { id: input.oldTokenId, revokedAt: null },
        data: {
          revokedAt: new Date(),
          replacedByTokenId: newRow.id,
        },
      });

      return { id: newRow.id };
    });
  }
}

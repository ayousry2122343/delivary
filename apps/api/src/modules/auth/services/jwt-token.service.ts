import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';

export interface JwtAccessPayload {
  sub: string;
  tenantId: string | null;
  role: string;
  clientApp: string;
  iat?: number;
  exp?: number;
}

export interface JwtRefreshPayload {
  sub: string;
  tenantId: string | null;
  clientApp: string;
  jti: string;
  iat?: number;
  exp?: number;
}

const DEFAULT_ACCESS_TTL = 900;
const DEFAULT_REFRESH_TTL = 2_592_000;

@Injectable()
export class JwtTokenService {
  constructor(private readonly jwt: JwtService) {}

  get accessTtlSeconds(): number {
    return Number(process.env.JWT_ACCESS_TTL ?? DEFAULT_ACCESS_TTL);
  }

  get refreshTtlSeconds(): number {
    return Number(process.env.JWT_REFRESH_TTL ?? DEFAULT_REFRESH_TTL);
  }

  async signAccessToken(payload: Omit<JwtAccessPayload, 'iat' | 'exp'>): Promise<string> {
    const secret = this.requireSecret('JWT_ACCESS_SECRET');
    return this.jwt.signAsync(payload, {
      secret,
      expiresIn: this.accessTtlSeconds,
    });
  }

  async signRefreshToken(payload: Omit<JwtRefreshPayload, 'iat' | 'exp'>): Promise<string> {
    const secret = this.requireSecret('JWT_REFRESH_SECRET');
    return this.jwt.signAsync(payload, {
      secret,
      expiresIn: this.refreshTtlSeconds,
    });
  }

  async verifyAccess(token: string): Promise<JwtAccessPayload> {
    const secret = this.requireSecret('JWT_ACCESS_SECRET');
    return this.jwt.verifyAsync<JwtAccessPayload>(token, { secret });
  }

  async verifyRefresh(token: string): Promise<JwtRefreshPayload> {
    const secret = this.requireSecret('JWT_REFRESH_SECRET');
    return this.jwt.verifyAsync<JwtRefreshPayload>(token, { secret });
  }

  /**
   * Hash a token (bcrypt cost 10) for storage / comparison.
   */
  async hashToken(token: string): Promise<string> {
    return bcrypt.hash(token, 10);
  }

  /**
   * Compare a plain refresh token against a stored bcrypt hash.
   */
  async compareToken(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }

  /**
   * Compute expiry Date for refresh tokens (now + refreshTtlSeconds).
   */
  refreshExpiryDate(): Date {
    return new Date(Date.now() + this.refreshTtlSeconds * 1000);
  }

  private requireSecret(envKey: string): string {
    const value = process.env[envKey];
    if (!value || value.length < 16) {
      throw new InternalServerErrorException(
        `${envKey} is not configured (must be at least 16 characters).`,
      );
    }
    return value;
  }
}

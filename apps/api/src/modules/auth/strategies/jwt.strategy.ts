import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtAccessPayload } from '../services/jwt-token.service';

export interface AuthUser {
  id: string;
  tenantId: string | null;
  role: string;
  clientApp: string;
}

function requireSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 16) {
    throw new InternalServerErrorException(
      'JWT_ACCESS_SECRET is not configured (must be at least 16 characters).',
    );
  }
  return secret;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: requireSecret(),
    });
  }

  validate(payload: JwtAccessPayload): AuthUser {
    return {
      id: payload.sub,
      tenantId: payload.tenantId,
      role: payload.role,
      clientApp: payload.clientApp,
    };
  }
}

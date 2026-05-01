import {
  Body,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { UserStatus } from '@prisma/client';
import { createId } from '@paralleldrive/cuid2';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { JwtTokenService } from './services/jwt-token.service';
import { RefreshTokenRepository } from './repositories/refresh-token.repository';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { TokenResponseDto } from './dto/verify-otp.dto';
import { AuthUser } from './strategies/jwt.strategy';

function unauthorized(code: string, message: string): HttpException {
  return new HttpException({ message, errorCode: code }, HttpStatus.UNAUTHORIZED);
}

@ApiTags('auth')
@Controller('auth')
export class TokenController {
  constructor(
    private readonly jwtTokens: JwtTokenService,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange a refresh token for a new access/refresh pair' })
  @ApiResponse({ status: 200, type: TokenResponseDto })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
  ): Promise<TokenResponseDto> {
    let payload;
    try {
      payload = await this.jwtTokens.verifyRefresh(dto.refreshToken);
    } catch {
      throw unauthorized('REFRESH_TOKEN_INVALID', 'Invalid refresh token.');
    }

    const headerClientApp = (req.headers['x-client-app'] as string | undefined) ?? null;
    if (headerClientApp && headerClientApp !== payload.clientApp) {
      throw unauthorized(
        'CLIENT_APP_MISMATCH',
        'Refresh token is bound to a different client app.',
      );
    }

    const row = await this.refreshTokens.findValidById(payload.jti, dto.refreshToken);
    if (!row) {
      throw unauthorized('REFRESH_TOKEN_INVALID', 'Refresh token not found, expired, or revoked.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      throw unauthorized('REFRESH_TOKEN_INVALID', 'User not found.');
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw unauthorized('USER_INACTIVE', 'User is not active.');
    }

    const newJti = createId();
    const newAccessToken = await this.jwtTokens.signAccessToken({
      sub: user.id,
      tenantId: payload.tenantId,
      role: user.role,
      clientApp: payload.clientApp,
    });
    const newRefreshToken = await this.jwtTokens.signRefreshToken({
      sub: user.id,
      tenantId: payload.tenantId,
      clientApp: payload.clientApp,
      jti: newJti,
    });

    await this.refreshTokens.rotate({
      oldTokenId: payload.jti,
      newTokenId: newJti,
      tenantId: payload.tenantId,
      userId: user.id,
      newPlainToken: newRefreshToken,
      clientApp: payload.clientApp,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      expiresAt: this.jwtTokens.refreshExpiryDate(),
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      expiresIn: this.jwtTokens.accessTtlSeconds,
      user: {
        id: user.id,
        phone: user.phone,
        role: user.role,
        status: user.status,
        locale: user.locale,
      },
    };
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke refresh token(s) for the current user' })
  async logout(
    @CurrentUser() user: AuthUser,
    @Body() dto: RefreshTokenDto,
    @Query('all') all?: string,
  ): Promise<{ revokedCount: number }> {
    const revokeAll = all === 'true' || all === '1';
    if (revokeAll) {
      const count = await this.refreshTokens.revokeAllForUser(
        user.tenantId,
        user.id,
        user.clientApp,
      );
      return { revokedCount: count };
    }

    let jti: string | null = null;
    try {
      const payload = await this.jwtTokens.verifyRefresh(dto.refreshToken);
      jti = payload.jti;
    } catch {
      // Garbage refresh token: nothing to revoke; treat as idempotent no-op.
      return { revokedCount: 0 };
    }

    const before = await this.prisma.refreshToken.findUnique({ where: { id: jti } });
    if (!before || before.revokedAt !== null) {
      return { revokedCount: 0 };
    }
    await this.refreshTokens.revoke(jti);
    return { revokedCount: 1 };
  }
}

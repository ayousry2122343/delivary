import {
  Body,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { UserStatus } from '@prisma/client';
import { createId } from '@paralleldrive/cuid2';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { JwtTokenService } from './services/jwt-token.service';
import { RefreshTokenRepository } from './repositories/refresh-token.repository';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { TokenResponseDto } from './dto/verify-otp.dto';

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
}

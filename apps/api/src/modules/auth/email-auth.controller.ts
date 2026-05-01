import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { UserRole, UserStatus, type User } from '@prisma/client';
import { createId } from '@paralleldrive/cuid2';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { JwtTokenService } from './services/jwt-token.service';
import { PasswordService } from './services/password.service';
import { RefreshTokenRepository } from './repositories/refresh-token.repository';
import { EmailLoginDto } from './dto/email-login.dto';
import { EmailRegisterDto } from './dto/email-register.dto';
import { TokenResponseDto } from './dto/verify-otp.dto';
import {
  EmailAlreadyExistsException,
  InvalidCredentialsException,
  UserSuspendedException,
} from './exceptions/auth.exceptions';

const DEFAULT_DEMO_TENANT_SLUG = 'demo';

@ApiTags('auth')
@Controller('auth/email')
export class EmailAuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtTokens: JwtTokenService,
    private readonly passwords: PasswordService,
    private readonly refreshTokens: RefreshTokenRepository,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Register a new user with email + password' })
  @ApiResponse({ status: 200, type: TokenResponseDto })
  async register(
    @Body() dto: EmailRegisterDto,
    @Req() req: Request,
  ): Promise<TokenResponseDto> {
    const strength = this.passwords.validateStrength(dto.password);
    if (!strength.valid) {
      throw new BadRequestException({
        errorCode: 'WEAK_PASSWORD',
        message: strength.reason ?? 'Password does not meet strength requirements',
      });
    }

    const tenantId = await this.resolveTenantId(req);
    const email = dto.email.toLowerCase();

    const existing = await this.prisma.user.findFirst({
      where: { tenantId, email },
      select: { id: true },
    });
    if (existing) {
      throw new EmailAlreadyExistsException();
    }

    const passwordHash = await this.passwords.hash(dto.password);
    const now = new Date();
    const user = await this.prisma.user.create({
      data: {
        tenantId,
        role: UserRole.CUSTOMER,
        email,
        passwordHash,
        emailVerified: false,
        fullName: dto.fullName ?? null,
        status: UserStatus.ACTIVE,
        lastLoginAt: now,
      },
    });

    return this.issueTokensForUser(user, req);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email + password' })
  @ApiResponse({ status: 200, type: TokenResponseDto })
  async login(@Body() dto: EmailLoginDto, @Req() req: Request): Promise<TokenResponseDto> {
    const tenantId = await this.resolveTenantId(req);
    const email = dto.email.toLowerCase();

    const user = await this.prisma.user.findFirst({
      where: { tenantId, email },
    });
    if (!user || !user.passwordHash) {
      throw new InvalidCredentialsException();
    }

    const ok = await this.passwords.compare(dto.password, user.passwordHash);
    if (!ok) {
      throw new InvalidCredentialsException();
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UserSuspendedException();
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return this.issueTokensForUser(updated, req);
  }

  /** Mints access + refresh tokens for a freshly authenticated user and persists the refresh row. */
  private async issueTokensForUser(user: User, req: Request): Promise<TokenResponseDto> {
    const clientApp = (req.headers['x-client-app'] as string | undefined) ?? 'customer-mobile';
    const jti = createId();

    const accessToken = await this.jwtTokens.signAccessToken({
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      clientApp,
    });
    const refreshToken = await this.jwtTokens.signRefreshToken({
      sub: user.id,
      tenantId: user.tenantId,
      clientApp,
      jti,
    });

    await this.refreshTokens.create({
      id: jti,
      tenantId: user.tenantId,
      userId: user.id,
      plainToken: refreshToken,
      clientApp,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
      expiresAt: this.jwtTokens.refreshExpiryDate(),
    });

    return {
      accessToken,
      refreshToken,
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

  /**
   * Resolve tenantId for the request. Prefer the value set by TenantResolverMiddleware
   * (subdomain or X-Tenant-Slug header). Fall back to the seeded `demo` tenant for
   * legacy clients that don't yet send the header.
   */
  private async resolveTenantId(req: Request): Promise<string> {
    const fromReq = (req as Request & { tenantId?: string }).tenantId;
    if (fromReq) return fromReq;
    const demo = await this.prisma.tenant.findUnique({
      where: { slug: DEFAULT_DEMO_TENANT_SLUG },
    });
    if (!demo) {
      throw new BadRequestException(
        'No tenant context resolved and default demo tenant is not seeded.',
      );
    }
    return demo.id;
  }
}

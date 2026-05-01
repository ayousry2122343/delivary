import {
  Controller,
  Post,
  Body,
  Req,
  HttpCode,
  HttpStatus,
  Inject,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { Request } from 'express';
import { OtpChannel, OtpPurpose, UserRole, UserStatus } from '@prisma/client';
import { createId } from '@paralleldrive/cuid2';
import { Public } from '../../common/decorators/public.decorator';
import { OtpService } from './services/otp.service';
import { JwtTokenService } from './services/jwt-token.service';
import { RefreshTokenRepository } from './repositories/refresh-token.repository';
import { SmsAdapter } from './sms/sms-adapter.interface';
import { SMS_ADAPTER } from './sms/sms.token';
import { SendOtpDto, SendOtpResponseDto } from './dto/send-otp.dto';
import { VerifyOtpDto, TokenResponseDto } from './dto/verify-otp.dto';
import { normalizePhone } from '../../common/utils/phone.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

const DEFAULT_DEMO_TENANT_SLUG = 'demo';

@ApiTags('auth')
@Controller('auth/phone')
export class AuthController {
  constructor(
    private readonly otp: OtpService,
    private readonly jwtTokens: JwtTokenService,
    private readonly prisma: PrismaService,
    private readonly refreshTokens: RefreshTokenRepository,
    @Inject(SMS_ADAPTER) private readonly sms: SmsAdapter,
  ) {}

  @Public()
  @Post('send-otp')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Send OTP to phone via SMS' })
  @ApiResponse({ status: 202, type: SendOtpResponseDto })
  async sendOtp(@Body() dto: SendOtpDto, @Req() req: Request): Promise<SendOtpResponseDto> {
    const phone = normalizePhone(dto.phone, dto.countryCode);
    const tenantId = (req as Request & { tenantId?: string }).tenantId ?? null;

    const { challengeId, code, expiresAt } = await this.otp.generate({
      tenantId,
      channel: OtpChannel.SMS,
      purpose: dto.purpose ?? OtpPurpose.LOGIN,
      identifier: phone,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      clientApp: req.headers['x-client-app'] as string | undefined,
    });

    await this.sms.send({
      to: phone,
      body: `Your Delivary verification code is ${code}. Valid for 5 minutes.`,
      tenantId: tenantId ?? undefined,
    });

    return { challengeId, expiresAt: expiresAt.toISOString() };
  }

  @Public()
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP and receive JWT tokens' })
  @ApiResponse({ status: 200, type: TokenResponseDto })
  async verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request): Promise<TokenResponseDto> {
    const verified = await this.otp.verify({
      challengeId: dto.challengeId,
      code: dto.code,
    });

    if (verified.channel !== OtpChannel.SMS) {
      throw new BadRequestException('This endpoint only handles phone (SMS) OTP challenges.');
    }

    // Prefer tenant from middleware (subdomain/header), then OTP challenge tenant,
    // then fall back to demo tenant for legacy clients that don't yet send X-Tenant-Slug.
    const reqTenantId = (req as Request & { tenantId?: string }).tenantId;
    let tenantId = reqTenantId ?? verified.tenantId;
    if (!tenantId) {
      const demoTenant = await this.prisma.tenant.findUnique({
        where: { slug: DEFAULT_DEMO_TENANT_SLUG },
      });
      if (!demoTenant) {
        throw new BadRequestException(
          'No tenant context resolved and default demo tenant is not seeded.',
        );
      }
      tenantId = demoTenant.id;
    }

    const phone = verified.identifier;
    const now = new Date();

    let user = await this.prisma.user.findUnique({
      where: { tenantId_phone: { tenantId, phone } },
    });
    if (user) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          phoneVerified: true,
          status: UserStatus.ACTIVE,
          lastLoginAt: now,
        },
      });
    } else {
      user = await this.prisma.user.create({
        data: {
          tenantId,
          role: UserRole.CUSTOMER,
          phone,
          phoneVerified: true,
          status: UserStatus.ACTIVE,
          lastLoginAt: now,
        },
      });
    }

    const clientApp = (req.headers['x-client-app'] as string | undefined) ?? 'customer-mobile';
    const jti = createId();

    const accessToken = await this.jwtTokens.signAccessToken({
      sub: user.id,
      tenantId,
      role: user.role,
      clientApp,
    });
    const refreshToken = await this.jwtTokens.signRefreshToken({
      sub: user.id,
      tenantId,
      clientApp,
      jti,
    });

    await this.refreshTokens.create({
      id: jti,
      tenantId,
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
}

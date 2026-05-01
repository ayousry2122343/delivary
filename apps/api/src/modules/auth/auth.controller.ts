import { Controller, Post, Body, Req, HttpCode, HttpStatus, Inject } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { Request } from 'express';
import { OtpChannel, OtpPurpose } from '@prisma/client';
import { Public } from '../../common/decorators/public.decorator';
import { OtpService } from './services/otp.service';
import { SmsAdapter } from './sms/sms-adapter.interface';
import { SMS_ADAPTER } from './sms/sms.token';
import { SendOtpDto, SendOtpResponseDto } from './dto/send-otp.dto';
import { normalizePhone } from '../../common/utils/phone.util';

@ApiTags('auth')
@Controller('auth/phone')
export class AuthController {
  constructor(
    private readonly otp: OtpService,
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
}

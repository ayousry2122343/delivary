import { describe, it, expect, beforeEach, vi } from 'vitest';
import { OtpChannel, OtpPurpose } from '@prisma/client';
import type { Request } from 'express';
import { AuthController } from './auth.controller';
import { OtpService } from './services/otp.service';
import { JwtTokenService } from './services/jwt-token.service';
import { RefreshTokenRepository } from './repositories/refresh-token.repository';
import { SmsAdapter } from './sms/sms-adapter.interface';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

describe('AuthController.sendOtp', () => {
  let otp: OtpService;
  let sms: SmsAdapter;
  let jwtTokens: JwtTokenService;
  let prisma: PrismaService;
  let refreshTokens: RefreshTokenRepository;
  let controller: AuthController;

  beforeEach(() => {
    otp = {
      generate: vi.fn().mockResolvedValue({
        challengeId: 'chg_123',
        code: '123456',
        expiresAt: new Date('2030-01-01T00:00:00Z'),
      }),
    } as unknown as OtpService;
    sms = {
      name: 'mock',
      send: vi.fn().mockResolvedValue({ providerId: 'mock_x', status: 'sent' }),
    };
    jwtTokens = {} as unknown as JwtTokenService;
    prisma = {} as unknown as PrismaService;
    refreshTokens = {} as unknown as RefreshTokenRepository;
    controller = new AuthController(otp, jwtTokens, prisma, refreshTokens, sms);
  });

  function buildReq(overrides: Partial<Request> = {}): Request {
    return {
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest', 'x-client-app': 'customer-mobile' },
      ...overrides,
    } as unknown as Request;
  }

  it('normalizes phone, generates OTP and sends SMS', async () => {
    const result = await controller.sendOtp(
      { phone: '01234567890', countryCode: 'EG' },
      buildReq(),
    );

    expect(otp.generate).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: OtpChannel.SMS,
        purpose: OtpPurpose.LOGIN,
        identifier: '+201234567890',
        ipAddress: '127.0.0.1',
        userAgent: 'jest',
        clientApp: 'customer-mobile',
      }),
    );
    expect(sms.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '+201234567890',
        body: expect.stringContaining('123456'),
      }),
    );
    expect(result).toEqual({
      challengeId: 'chg_123',
      expiresAt: '2030-01-01T00:00:00.000Z',
    });
  });

  it('honors provided purpose and falls back to LOGIN otherwise', async () => {
    await controller.sendOtp(
      { phone: '+201234567890', purpose: OtpPurpose.PHONE_VERIFICATION },
      buildReq(),
    );
    expect(otp.generate).toHaveBeenCalledWith(
      expect.objectContaining({ purpose: OtpPurpose.PHONE_VERIFICATION }),
    );
  });
});

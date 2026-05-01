import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { OtpChannel, OtpPurpose } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import {
  OtpAlreadyConsumedException,
  OtpExpiredException,
  OtpInvalidCodeException,
  OtpMaxAttemptsExceededException,
  TooManyOtpRequestsException,
} from '../exceptions/otp.exceptions';

export interface GenerateOtpInput {
  tenantId?: string | null;
  channel: OtpChannel;
  purpose: OtpPurpose;
  identifier: string;
  ipAddress?: string;
  userAgent?: string;
  clientApp?: string;
}

export interface GenerateOtpResult {
  challengeId: string;
  code: string;
  expiresAt: Date;
}

export interface VerifyOtpInput {
  challengeId: string;
  code: string;
}

export interface VerifyOtpResult {
  tenantId: string | null;
  identifier: string;
  channel: OtpChannel;
  purpose: OtpPurpose;
}

const DEFAULT_OTP_TTL_SECONDS = 300;
const DEFAULT_OTP_LENGTH = 6;
const DEFAULT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_SECONDS = 60;
const BCRYPT_COST = 10;

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(private readonly prisma: PrismaService) {}

  async generate(input: GenerateOtpInput): Promise<GenerateOtpResult> {
    const tenantId = input.tenantId ?? null;
    const now = new Date();
    const rateWindowStart = new Date(now.getTime() - RATE_LIMIT_WINDOW_SECONDS * 1000);

    // Rate limit: if any non-expired, non-consumed challenge exists for this
    // (tenant, identifier, purpose) created within the last 60s, reject.
    const recent = await this.prisma.otpChallenge.findFirst({
      where: {
        tenantId,
        identifier: input.identifier,
        purpose: input.purpose,
        consumedAt: null,
        expiresAt: { gt: now },
        createdAt: { gt: rateWindowStart },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (recent) {
      throw new TooManyOtpRequestsException();
    }

    const code = this.generateNumericCode();
    const ttlSeconds = Number(process.env.OTP_TTL_SECONDS ?? DEFAULT_OTP_TTL_SECONDS);
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
    const codeHash = await bcrypt.hash(code, BCRYPT_COST);

    const row = await this.prisma.otpChallenge.create({
      data: {
        tenantId,
        channel: input.channel,
        purpose: input.purpose,
        identifier: input.identifier,
        codeHash,
        expiresAt,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        clientApp: input.clientApp,
      },
    });

    this.logger.log(
      `Generated OTP challenge id=${row.id} channel=${row.channel} purpose=${row.purpose} identifier=${row.identifier}`,
    );

    return { challengeId: row.id, code, expiresAt };
  }

  async verify(input: VerifyOtpInput): Promise<VerifyOtpResult> {
    const challenge = await this.prisma.otpChallenge.findUnique({
      where: { id: input.challengeId },
    });
    if (!challenge) {
      throw new NotFoundException('OTP challenge not found.');
    }

    const now = new Date();
    if (challenge.consumedAt) {
      throw new OtpAlreadyConsumedException();
    }
    if (challenge.expiresAt.getTime() <= now.getTime()) {
      throw new OtpExpiredException();
    }

    // Increment attempts before evaluating the code.
    const updated = await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { attemptsMade: { increment: 1 } },
    });

    if (updated.attemptsMade > updated.maxAttempts) {
      // Cap reached — burn the challenge so it cannot be retried.
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: now },
      });
      throw new OtpMaxAttemptsExceededException();
    }

    const matches = await bcrypt.compare(input.code, challenge.codeHash);
    if (!matches) {
      // If this attempt itself reaches the cap, burn the challenge as well.
      if (updated.attemptsMade >= updated.maxAttempts) {
        await this.prisma.otpChallenge.update({
          where: { id: challenge.id },
          data: { consumedAt: now },
        });
        throw new OtpMaxAttemptsExceededException();
      }
      throw new OtpInvalidCodeException();
    }

    // Success: mark consumed.
    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    });

    return {
      tenantId: challenge.tenantId,
      identifier: challenge.identifier,
      channel: challenge.channel,
      purpose: challenge.purpose,
    };
  }

  private generateNumericCode(): string {
    const length = Number(process.env.OTP_LENGTH ?? DEFAULT_OTP_LENGTH);
    const max = 10 ** length;
    const value = Math.floor(Math.random() * max);
    return value.toString().padStart(length, '0');
  }
}

export { DEFAULT_MAX_ATTEMPTS };

import { Test } from '@nestjs/testing';
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { OtpChannel, OtpPurpose } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { OtpService } from './otp.service';
import {
  OtpAlreadyConsumedException,
  OtpExpiredException,
  OtpInvalidCodeException,
  OtpMaxAttemptsExceededException,
  TooManyOtpRequestsException,
} from '../exceptions/otp.exceptions';

// Unique identifier per test file run, so parallel files don't trample each other.
const TEST_IDENTIFIER = `+20127${Math.floor(Math.random() * 1_000_000)
  .toString()
  .padStart(7, '0')}`;

describe('OtpService', () => {
  let service: OtpService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [PrismaService, OtpService],
    }).compile();

    prisma = module.get<PrismaService>(PrismaService);
    service = module.get<OtpService>(OtpService);
    await prisma.$connect();
    await prisma.otpChallenge.deleteMany({ where: { identifier: TEST_IDENTIFIER } });
  });

  afterAll(async () => {
    await prisma.otpChallenge.deleteMany({ where: { identifier: TEST_IDENTIFIER } });
    await prisma.$disconnect();
  });

  const baseInput = {
    tenantId: null,
    channel: OtpChannel.SMS,
    purpose: OtpPurpose.LOGIN,
    identifier: TEST_IDENTIFIER,
  };

  describe('generate', () => {
    it('returns a 6-digit numeric code (zero-padded)', async () => {
      const result = await service.generate(baseInput);
      expect(result.code).toMatch(/^\d{6}$/);
    });

    it('returns expiresAt in the future', async () => {
      const before = Date.now();
      const result = await service.generate(baseInput);
      expect(result.expiresAt.getTime()).toBeGreaterThan(before);
    });

    it('saves a row with hashed code (hash != plain)', async () => {
      const result = await service.generate(baseInput);
      const row = await prisma.otpChallenge.findUnique({ where: { id: result.challengeId } });
      expect(row).not.toBeNull();
      expect(row!.codeHash).not.toBe(result.code);
      expect(await bcrypt.compare(result.code, row!.codeHash)).toBe(true);
    });

    it('throws TooManyOtpRequestsException when called twice within 60s for same (tenant, identifier, purpose)', async () => {
      await service.generate(baseInput);
      await expect(service.generate(baseInput)).rejects.toBeInstanceOf(
        TooManyOtpRequestsException,
      );
    });

    it('allows a new challenge after the previous one has expired', async () => {
      const first = await service.generate(baseInput);
      // Force expiry on the first challenge.
      await prisma.otpChallenge.update({
        where: { id: first.challengeId },
        data: { expiresAt: new Date(0) },
      });
      const second = await service.generate(baseInput);
      expect(second.challengeId).not.toBe(first.challengeId);
    });
  });

  describe('verify', () => {
    it('returns success info on correct code', async () => {
      const generated = await service.generate(baseInput);
      const result = await service.verify({
        challengeId: generated.challengeId,
        code: generated.code,
      });
      expect(result.identifier).toBe(baseInput.identifier);
      expect(result.purpose).toBe(OtpPurpose.LOGIN);
      expect(result.channel).toBe(OtpChannel.SMS);
      expect(result.tenantId).toBeNull();
    });

    it('throws OtpInvalidCodeException on wrong code', async () => {
      const generated = await service.generate(baseInput);
      await expect(
        service.verify({ challengeId: generated.challengeId, code: '000000' }),
      ).rejects.toBeInstanceOf(OtpInvalidCodeException);
    });

    it('increments attemptsMade on each verification attempt', async () => {
      const generated = await service.generate(baseInput);
      await service.verify({ challengeId: generated.challengeId, code: generated.code }).catch(() => undefined);
      const row = await prisma.otpChallenge.findUnique({ where: { id: generated.challengeId } });
      expect(row!.attemptsMade).toBeGreaterThan(0);
    });

    it('throws OtpExpiredException after expiresAt has passed', async () => {
      const generated = await service.generate(baseInput);
      await prisma.otpChallenge.update({
        where: { id: generated.challengeId },
        data: { expiresAt: new Date(0) },
      });
      await expect(
        service.verify({ challengeId: generated.challengeId, code: generated.code }),
      ).rejects.toBeInstanceOf(OtpExpiredException);
    });

    it('throws OtpMaxAttemptsExceededException after 5 wrong attempts', async () => {
      const generated = await service.generate(baseInput);
      for (let i = 0; i < 4; i++) {
        await service
          .verify({ challengeId: generated.challengeId, code: '111111' })
          .catch(() => undefined);
      }
      // The 5th attempt should hit the cap and throw OtpMaxAttemptsExceededException.
      await expect(
        service.verify({ challengeId: generated.challengeId, code: '111111' }),
      ).rejects.toBeInstanceOf(OtpMaxAttemptsExceededException);
    });

    it('throws OtpAlreadyConsumedException on second use of the same challenge', async () => {
      const generated = await service.generate(baseInput);
      await service.verify({ challengeId: generated.challengeId, code: generated.code });
      await expect(
        service.verify({ challengeId: generated.challengeId, code: generated.code }),
      ).rejects.toBeInstanceOf(OtpAlreadyConsumedException);
    });

    it('throws NotFoundException for unknown challengeId', async () => {
      await expect(
        service.verify({ challengeId: 'does-not-exist', code: '123456' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});

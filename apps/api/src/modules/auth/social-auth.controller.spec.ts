import { Test } from '@nestjs/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { SocialAuthController } from './social-auth.controller';
import { OAuthNotConfiguredException } from './exceptions/auth.exceptions';

describe('SocialAuthController (stub)', () => {
  let controller: SocialAuthController;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [SocialAuthController],
    }).compile();
    controller = module.get(SocialAuthController);
  });

  it.each(['google', 'apple', 'facebook'] as const)(
    'throws OAuthNotConfiguredException for %s',
    async (provider) => {
      await expect(
        controller.loginWithProvider({ provider, idToken: 'fake-token' }),
      ).rejects.toBeInstanceOf(OAuthNotConfiguredException);
    },
  );

  it('OAuthNotConfiguredException carries 501 status and OAUTH_NOT_CONFIGURED code', async () => {
    try {
      await controller.loginWithProvider({ provider: 'google', idToken: 'x' });
      throw new Error('expected to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(OAuthNotConfiguredException);
      const e = err as OAuthNotConfiguredException;
      expect(e.getStatus()).toBe(501);
      const body = e.getResponse() as { errorCode: string };
      expect(body.errorCode).toBe('OAUTH_NOT_CONFIGURED');
    }
  });
});

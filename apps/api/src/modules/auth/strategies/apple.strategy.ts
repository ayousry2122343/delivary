import { Injectable, Logger } from '@nestjs/common';

/**
 * STUB: Apple OAuth (Sign in with Apple) strategy.
 *
 * To be implemented in Phase 2:
 * - Fetch Apple's JWKS at https://appleid.apple.com/auth/keys
 * - Verify id_token signature, `iss=https://appleid.apple.com`, audience=APPLE_CLIENT_ID
 * - Extract `sub` (Apple user id), `email`, `email_verified`, optional `name` from initial signup
 * - Upsert User by (tenantId, email); link `apple_subject` for future logins
 * - Issue our JWT pair
 *
 * Required env vars: APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY, APPLE_CLIENT_ID
 *   (one bundle id per native app + service id for web)
 */
@Injectable()
export class AppleStrategy {
  private readonly logger = new Logger(AppleStrategy.name);

  async verifyIdToken(_idToken: string): Promise<never> {
    this.logger.warn('AppleStrategy.verifyIdToken called but not implemented');
    throw new Error('AppleStrategy.verifyIdToken not implemented (Phase 2)');
  }
}

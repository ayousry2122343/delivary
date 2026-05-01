import { Injectable, Logger } from '@nestjs/common';

/**
 * STUB: Google OAuth strategy.
 *
 * To be implemented in Phase 2:
 * - Install `google-auth-library`
 * - Verify id_token via OAuth2Client.verifyIdToken({idToken, audience: GOOGLE_CLIENT_ID})
 * - Extract `sub`, `email`, `email_verified`, `name`, `picture`
 * - Upsert User by (tenantId, email); link `google_subject` for future logins
 * - Issue our JWT pair
 *
 * Required env vars: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (web/mobile each)
 */
@Injectable()
export class GoogleStrategy {
  private readonly logger = new Logger(GoogleStrategy.name);

  async verifyIdToken(_idToken: string): Promise<never> {
    this.logger.warn('GoogleStrategy.verifyIdToken called but not implemented');
    throw new Error('GoogleStrategy.verifyIdToken not implemented (Phase 2)');
  }
}

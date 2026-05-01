import { Injectable, Logger } from '@nestjs/common';

/**
 * STUB: Facebook OAuth strategy.
 *
 * To be implemented in Phase 2:
 * - Verify access_token (id_token equivalent) via Graph API debug_token endpoint:
 *     GET https://graph.facebook.com/debug_token?input_token=<token>&access_token=<app_token>
 *   App token = `${FB_APP_ID}|${FB_APP_SECRET}`
 * - Confirm `app_id`, `is_valid`, scopes; fetch user via /me?fields=id,email,name,picture
 * - Upsert User by (tenantId, email); link `facebook_subject` for future logins
 * - Issue our JWT pair
 *
 * Required env vars: FB_APP_ID, FB_APP_SECRET
 */
@Injectable()
export class FacebookStrategy {
  private readonly logger = new Logger(FacebookStrategy.name);

  async verifyIdToken(_idToken: string): Promise<never> {
    this.logger.warn('FacebookStrategy.verifyIdToken called but not implemented');
    throw new Error('FacebookStrategy.verifyIdToken not implemented (Phase 2)');
  }
}

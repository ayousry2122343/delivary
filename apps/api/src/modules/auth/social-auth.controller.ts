import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { SocialLoginDto } from './dto/social-login.dto';
import { OAuthNotConfiguredException } from './exceptions/auth.exceptions';

@ApiTags('auth')
@Controller('auth/social')
export class SocialAuthController {
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Login or register via OAuth provider id_token (Google/Apple/Facebook)',
    description: 'STUB: returns 501 until OAuth credentials are configured (Phase 2).',
  })
  @ApiResponse({ status: 501, description: 'OAuth provider not configured' })
  async loginWithProvider(@Body() dto: SocialLoginDto): Promise<never> {
    // FIXME (Phase 2): verify idToken with provider's public keys, extract subject + email,
    // upsert User, issue JWT tokens. For now, refuse so callers know it's not ready.
    throw new OAuthNotConfiguredException(dto.provider);
  }
}

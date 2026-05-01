import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { SkipTenantContext } from '../../common/decorators/skip-tenant-context.decorator';
import { SaasService } from './saas.service';
import { SaasSignupDto, SaasSignupResponseDto } from './dto/signup.dto';

@ApiTags('saas')
@Controller('saas')
export class SaasController {
  constructor(private readonly saas: SaasService) {}

  @Public()
  @SkipTenantContext()
  @Post('signup')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Sign up as a new tenant (30-day trial)' })
  @ApiResponse({ status: 201, type: SaasSignupResponseDto })
  async signup(
    @Body() dto: SaasSignupDto,
    @Req() req: Request,
  ): Promise<SaasSignupResponseDto> {
    const r = await this.saas.signup(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      clientApp: (req.headers['x-client-app'] as string | undefined) ?? 'admin-web',
    });
    return {
      tenant: {
        id: r.tenant.id,
        slug: r.tenant.slug,
        name: r.tenant.name,
        status: r.tenant.status,
        trialEndsAt: r.tenant.trialEndsAt.toISOString(),
      },
      admin: r.admin,
      accessToken: r.accessToken,
      refreshToken: r.refreshToken,
    };
  }

  @Public()
  @SkipTenantContext()
  @Get('plans')
  @ApiOperation({ summary: 'List available subscription plans (public catalog)' })
  async listPlans() {
    return this.saas.listPlans();
  }
}

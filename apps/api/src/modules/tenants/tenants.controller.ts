import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Tenant, TenantSubscription, UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantsService } from './tenants.service';
import { TenantUsageService } from './tenant-usage.service';
import { TenantNotFoundException } from './tenant.exceptions';
import { TenantMeResponseDto, UpdateTenantDto } from './dto/tenant-me.dto';

type TenantWithSubscription = Tenant & { subscription: TenantSubscription | null };

@ApiTags('tenants')
@ApiBearerAuth()
@Controller('tenants/me')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TENANT_ADMIN, UserRole.TENANT_COUNTRY_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
export class TenantsController {
  constructor(
    private readonly tenants: TenantsService,
    private readonly prisma: PrismaService,
    private readonly usage: TenantUsageService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get my tenant details' })
  async getMyTenant(
    @CurrentUser() user: { tenantId: string | null },
  ): Promise<TenantMeResponseDto> {
    if (!user.tenantId) throw new TenantNotFoundException();
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: user.tenantId },
      include: { subscription: true },
    });
    if (!tenant) throw new TenantNotFoundException();
    return this.toDto(tenant);
  }

  @Patch()
  @ApiOperation({ summary: 'Update my tenant details (name, branding, config)' })
  async updateMyTenant(
    @CurrentUser() user: { tenantId: string | null },
    @Body() dto: UpdateTenantDto,
  ): Promise<TenantMeResponseDto> {
    if (!user.tenantId) throw new TenantNotFoundException();
    const data: Record<string, unknown> = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.branding !== undefined) data.brandingJson = dto.branding;
    if (dto.config !== undefined) data.configJson = dto.config;

    const updated = await this.prisma.tenant.update({
      where: { id: user.tenantId },
      data,
      include: { subscription: true },
    });

    // Invalidate Redis cache so the next tenant resolution picks up the new state.
    await this.tenants.invalidateCache(updated.slug);
    if (updated.customDomain) {
      await this.tenants.invalidateCache(updated.customDomain);
    }
    return this.toDto(updated);
  }

  @Get('usage')
  @ApiOperation({ summary: 'Get my tenant\'s current-month usage and plan limits' })
  async getUsage(@CurrentUser() user: { tenantId: string | null }) {
    if (!user.tenantId) throw new TenantNotFoundException();
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: user.tenantId },
      include: { subscription: { include: { plan: true } } },
    });
    if (!tenant) throw new TenantNotFoundException();
    const metrics = await this.usage.getCurrentSnapshot(user.tenantId);
    const plan = tenant.subscription?.plan ?? null;
    return {
      period: this.usage.currentPeriodMonth(),
      metrics,
      limits: {
        ORDERS: plan?.maxOrdersPerMonth ?? -1,
        VENDORS: plan?.maxVendors ?? -1,
        DRIVERS: plan?.maxDrivers ?? -1,
        ADMIN_USERS: plan?.maxAdminUsers ?? -1,
      },
    };
  }

  private toDto(tenant: TenantWithSubscription): TenantMeResponseDto {
    return {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      status: tenant.status,
      planTier: tenant.planTier,
      trialEndsAt: tenant.trialEndsAt?.toISOString() ?? null,
      customDomain: tenant.customDomain,
      branding: (tenant.brandingJson as Record<string, unknown>) ?? {},
      config: (tenant.configJson as Record<string, unknown>) ?? {},
      subscription: tenant.subscription
        ? {
            status: tenant.subscription.status,
            planTier: tenant.planTier,
            currentPeriodEnd: tenant.subscription.currentPeriodEnd.toISOString(),
            trialEndsAt: tenant.subscription.trialEndsAt?.toISOString() ?? null,
          }
        : null,
      createdAt: tenant.createdAt.toISOString(),
    };
  }
}

import { Controller, Get, NotFoundException, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AnalyticsService } from './analytics.service';
import { DashboardQueryDto } from './dto/dashboard-query.dto';
import { TimeSeriesQueryDto } from './dto/time-series-query.dto';

interface AuthUser {
  id: string;
  tenantId: string | null;
  role: string;
  clientApp: string;
}

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('dashboard')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Full dashboard KPIs' })
  async getDashboard(@Query() query: DashboardQueryDto) {
    return { data: await this.analytics.getDashboard(query) };
  }

  @Get('dashboard/vendor')
  @Roles(UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Vendor-scoped dashboard' })
  async getVendorDashboard(
    @CurrentUser() user: AuthUser,
    @Query() query: DashboardQueryDto,
  ) {
    const vendor = await this.prisma.vendor.findFirst({
      where: { ownerId: user.id },
      select: { id: true },
    });
    if (!vendor) throw new NotFoundException('Vendor not found for this user');
    return { data: await this.analytics.getVendorDashboard(vendor.id, query) };
  }

  @Get('dashboard/driver')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Driver-scoped dashboard' })
  async getDriverDashboard(
    @CurrentUser() user: AuthUser,
    @Query() query: DashboardQueryDto,
  ) {
    const profile = await this.prisma.driverProfile.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!profile) throw new NotFoundException('Driver profile not found');
    return { data: await this.analytics.getDriverDashboard(profile.id, query) };
  }

  @Get('reports/time-series')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Time-series data for charts' })
  async getTimeSeries(@Query() query: TimeSeriesQueryDto) {
    return { data: await this.analytics.getTimeSeries(query) };
  }

  @Get('reports/top-vendors')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Top vendors by revenue' })
  async getTopVendors(@Query() query: TimeSeriesQueryDto) {
    const result = await this.analytics.getTopVendors(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('reports/top-products')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Top products' })
  async getTopProducts(
    @CurrentUser() user: AuthUser,
    @Query() query: TimeSeriesQueryDto,
  ) {
    let vendorId: string | undefined;
    if (user.role === UserRole.VENDOR_OWNER) {
      const vendor = await this.prisma.vendor.findFirst({
        where: { ownerId: user.id },
        select: { id: true },
      });
      vendorId = vendor?.id;
    }
    const result = await this.analytics.getTopProducts(query, vendorId);
    return { data: result.data, meta: { total: result.total } };
  }
}

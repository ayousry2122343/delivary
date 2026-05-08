import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { ExpressConfigService } from './services/express-config.service';
import {
  UpdateZoneExpressDto,
  UpdateBranchExpressDto,
  CheckEligibilityQueryDto,
  ExpressZoneQueryDto,
} from './dto/express-config.dto';

@ApiTags('quick-commerce')
@ApiBearerAuth()
@Controller('quick-commerce')
@UseGuards(JwtAuthGuard, RolesGuard)
export class QuickCommerceController {
  constructor(
    private readonly expressConfig: ExpressConfigService,
  ) {}

  // ─── Express Config ───

  @Patch('express/zones/:zoneId')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Enable/configure express on a delivery zone' })
  async updateZoneExpress(
    @Param('zoneId') zoneId: string,
    @Body() dto: UpdateZoneExpressDto,
  ) {
    return { data: await this.expressConfig.updateZoneExpressConfig(zoneId, dto) };
  }

  @Get('express/zones')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'List express-enabled zones for a city' })
  async listExpressZones(@Query() query: ExpressZoneQueryDto) {
    return { data: await this.expressConfig.getExpressZones(query.cityId) };
  }

  @Patch('express/branches/:branchId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Configure branch express settings' })
  async updateBranchExpress(
    @Param('branchId') branchId: string,
    @Body() dto: UpdateBranchExpressDto,
  ) {
    return { data: await this.expressConfig.updateBranchExpressConfig(branchId, dto) };
  }

  @Get('express/check-eligibility')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Check express delivery eligibility' })
  async checkEligibility(@Query() query: CheckEligibilityQueryDto) {
    return { data: await this.expressConfig.checkExpressEligibility(query.branchId, query.lat, query.lng) };
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { SkipTenantContext } from '../../common/decorators/skip-tenant-context.decorator';
import { DeliveryZonesService } from '../geography/services/delivery-zones.service';
import { CreateZoneDto, UpdateZoneDto } from '../geography/dto/zone.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/zones')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PLATFORM_SUPER_ADMIN)
@SkipTenantContext()
export class AdminZonesController {
  constructor(private readonly zones: DeliveryZonesService) {}

  @Get()
  @ApiOperation({ summary: 'List all delivery zones (admin view)' })
  async listAll() {
    return this.zones.listAll();
  }

  @Post()
  @ApiOperation({ summary: 'Create a delivery zone' })
  async create(@Body() dto: CreateZoneDto) {
    return this.zones.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a delivery zone' })
  async update(@Param('id') id: string, @Body() dto: UpdateZoneDto) {
    return this.zones.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a delivery zone' })
  async delete(@Param('id') id: string) {
    await this.zones.delete(id);
  }

  @Get('cities/:cityId')
  @ApiOperation({ summary: 'List zones by city (admin view)' })
  async list(@Param('cityId') cityId: string) {
    return this.zones.listByCity(cityId);
  }
}

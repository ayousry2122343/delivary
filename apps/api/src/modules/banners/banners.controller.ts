import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { BannersService } from './banners.service';
import {
  CreateBannerDto,
  UpdateBannerDto,
  ReorderBannersDto,
  BannerListQueryDto,
} from './dto/banner.dto';

@ApiTags('marketing')
@ApiBearerAuth()
@Controller('marketing/banners')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BannersController {
  constructor(private readonly banners: BannersService) {}

  @Post()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Create banner' })
  async create(@Body() dto: CreateBannerDto) {
    return { data: await this.banners.create(dto) };
  }

  @Get()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List all banners (admin)' })
  async list(@Query() query: BannerListQueryDto) {
    const result = await this.banners.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('active')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Get active banners for display' })
  async findActive() {
    return { data: await this.banners.findActive() };
  }

  @Patch('reorder')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Reorder banners' })
  async reorder(@Body() dto: ReorderBannersDto) {
    return { data: await this.banners.reorder(dto) };
  }

  @Patch(':id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Update banner' })
  async update(@Param('id') id: string, @Body() dto: UpdateBannerDto) {
    return { data: await this.banners.update(id, dto) };
  }

  @Delete(':id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Delete banner' })
  async remove(@Param('id') id: string) {
    return { data: await this.banners.remove(id) };
  }
}

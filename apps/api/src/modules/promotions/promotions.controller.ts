import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PromotionsService } from './promotions.service';
import {
  CreatePromotionDto,
  UpdatePromotionDto,
  PromotionListQueryDto,
  ValidateCouponDto,
} from './dto/promotion.dto';

@ApiTags('promotions')
@ApiBearerAuth()
@Controller('promotions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PromotionsController {
  constructor(private readonly promotions: PromotionsService) {}

  @Post()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a promotion' })
  async create(@Body() dto: CreatePromotionDto) {
    return { data: await this.promotions.create(dto) };
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Update a promotion' })
  async update(@Param('id') id: string, @Body() dto: UpdatePromotionDto) {
    return { data: await this.promotions.update(id, dto) };
  }

  @Get()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List promotions (paginated)' })
  async list(@Query() query: PromotionListQueryDto) {
    const result = await this.promotions.findAll(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get(':id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Get promotion detail' })
  async getById(@Param('id') id: string) {
    return { data: await this.promotions.findById(id) };
  }

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Validate a coupon code' })
  async validate(
    @CurrentUser() user: { id: string },
    @Body() dto: ValidateCouponDto,
  ) {
    return { data: await this.promotions.validateCouponForOrder(dto.code, user.id, dto.orderId) };
  }
}

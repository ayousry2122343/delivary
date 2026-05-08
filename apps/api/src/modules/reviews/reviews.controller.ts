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
import { ReviewsService } from './reviews.service';
import {
  CreateReviewDto,
  VendorReplyDto,
  ReviewListQueryDto,
  AdminReviewQueryDto,
} from './dto/review.dto';

@ApiTags('reviews')
@ApiBearerAuth()
@Controller('reviews')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post()
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Create a review for a delivered order' })
  async create(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateReviewDto,
  ) {
    return { data: await this.reviews.create(user.id, dto) };
  }

  @Get('vendor/:vendorId')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Get visible reviews for a vendor' })
  async findByVendor(
    @Param('vendorId') vendorId: string,
    @Query() query: ReviewListQueryDto,
  ) {
    const result = await this.reviews.findByVendor(vendorId, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('vendor/:vendorId/stats')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Get vendor rating stats and distribution' })
  async getVendorStats(@Param('vendorId') vendorId: string) {
    return { data: await this.reviews.getVendorStats(vendorId) };
  }

  @Post(':id/reply')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Vendor owner replies to a review' })
  async vendorReply(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: VendorReplyDto,
  ) {
    return { data: await this.reviews.vendorReply(id, user.id, dto.reply) };
  }

  @Get()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List all reviews (admin)' })
  async findAll(@Query() query: AdminReviewQueryDto) {
    const result = await this.reviews.findAll(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Patch(':id/visibility')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Toggle review visibility (admin)' })
  async toggleVisibility(@Param('id') id: string) {
    return { data: await this.reviews.toggleVisibility(id) };
  }
}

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
import { OrdersService } from './orders.service';
import { CreateOrderDto, UpdateOrderStatusDto, OrderListQueryDto } from './dto/order.dto';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly prisma: PrismaService,
  ) {}

  // ─── Customer Endpoints ───

  @Post()
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Create order from cart' })
  async createOrder(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Body() dto: CreateOrderDto,
  ) {
    return { data: await this.orders.createFromCart(user.id, dto) };
  }

  @Get()
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List my orders (paginated)' })
  async listMyOrders(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Query() query: OrderListQueryDto,
  ) {
    const result = await this.orders.listByUser(user.id, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('vendor')
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'List orders for my vendor(s) (paginated, filterable)' })
  async listVendorOrders(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Query() query: OrderListQueryDto,
  ) {
    const vendors = await this.prisma.vendor.findMany({
      where: { ownerId: user.id, deletedAt: null },
      select: { id: true },
    });
    const vendorIds = vendors.map((v) => v.id);
    const result = await this.orders.listByVendor(vendorIds, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('admin')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List all tenant orders (paginated)' })
  async listAllOrders(@Query() query: OrderListQueryDto) {
    const result = await this.orders.listAll(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('admin/:id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Get order detail (admin, tenant-scoped)' })
  async getOrderForAdmin(@Param('id') id: string) {
    return { data: await this.orders.findByIdForAdmin(id) };
  }

  @Get(':id')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get order detail' })
  async getOrder(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Param('id') id: string,
  ) {
    return { data: await this.orders.findById(id, user.id) };
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Cancel order (only if PENDING or ACCEPTED)' })
  async cancelOrder(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Param('id') id: string,
  ) {
    return { data: await this.orders.cancelOrder(id, user.id) };
  }

  @Patch(':id/status')
  @Roles(
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Update order status (with state machine validation)' })
  async updateOrderStatus(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    const isAdmin =
      user.role === UserRole.TENANT_ADMIN ||
      user.role === UserRole.PLATFORM_SUPER_ADMIN;
    return { data: await this.orders.updateStatus(id, dto, user.id, isAdmin) };
  }
}

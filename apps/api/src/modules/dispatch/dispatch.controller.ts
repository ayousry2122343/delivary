import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
import { DispatchService } from './dispatch.service';
import {
  CreateDispatchDto,
  DriverRespondDto,
  ManualAssignDto,
  DispatchListQueryDto,
} from './dto/dispatch.dto';

@ApiTags('dispatch')
@ApiBearerAuth()
@Controller('dispatch')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DispatchController {
  constructor(private readonly dispatch: DispatchService) {}

  // ─── Admin Endpoints ───

  @Post()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Create dispatch — trigger auto-assignment' })
  async createDispatch(@Body() dto: CreateDispatchDto) {
    return { data: await this.dispatch.createDispatch(dto) };
  }

  @Post('manual')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Manually assign driver to order' })
  async manualAssign(@Body() dto: ManualAssignDto) {
    return { data: await this.dispatch.manualAssign(dto) };
  }

  @Get()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List dispatches (paginated)' })
  async list(@Query() query: DispatchListQueryDto) {
    const result = await this.dispatch.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('order/:orderId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Get all dispatch attempts for an order' })
  async getByOrder(@Param('orderId') orderId: string) {
    return { data: await this.dispatch.getByOrder(orderId) };
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Cancel active dispatches for an order' })
  async cancelDispatch(@Param('id') orderId: string) {
    return { data: await this.dispatch.cancelDispatch(orderId) };
  }

  // ─── Driver Endpoints ───

  @Post('respond')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Driver accepts or rejects dispatch assignment' })
  async driverRespond(
    @CurrentUser() user: { id: string },
    @Body() dto: DriverRespondDto,
  ) {
    return { data: await this.dispatch.driverRespond(user.id, dto) };
  }

  @Get('me')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Get my current dispatch assignment' })
  async getMyAssignment(@CurrentUser() user: { id: string }) {
    return { data: await this.dispatch.getMyAssignment(user.id) };
  }
}

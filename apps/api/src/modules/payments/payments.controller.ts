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
import { Public } from '../../common/decorators/public.decorator';
import { PaymentsService } from './payments.service';
import {
  InitiatePaymentDto,
  RefundPaymentDto,
  PaymentListQueryDto,
} from './dto/payment.dto';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  // ─── Customer Endpoints ───

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Initiate payment for an order' })
  async initiatePayment(
    @CurrentUser() user: { id: string },
    @Body() dto: InitiatePaymentDto,
  ) {
    return { data: await this.payments.initiatePayment(user.id, dto) };
  }

  @Get('order/:orderId')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER, UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Get payments for an order' })
  async getByOrder(@Param('orderId') orderId: string) {
    return { data: await this.payments.getByOrder(orderId) };
  }

  // ─── Admin Endpoints ───

  @Get()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List all payments (paginated)' })
  async list(@Query() query: PaymentListQueryDto) {
    const result = await this.payments.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Get payment detail' })
  async getById(@Param('id') id: string) {
    return { data: await this.payments.getById(id) };
  }

  @Post(':id/refund')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Refund a payment (full or partial)' })
  async refund(
    @Param('id') id: string,
    @Body() dto: RefundPaymentDto,
  ) {
    return { data: await this.payments.refund(id, dto) };
  }

  // ─── Webhook Endpoint ───

  @Public()
  @Post('webhook/:gateway')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Payment gateway webhook callback' })
  async webhook(
    @Param('gateway') _gateway: string,
    @Body() body: Record<string, unknown>,
  ) {
    const transactionId = body['transactionId'] as string | undefined;
    if (!transactionId) {
      return { data: { success: false, message: 'Missing transactionId' } };
    }
    const result = await this.payments.confirmPayment(transactionId, body);
    return { data: result };
  }
}

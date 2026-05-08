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
import { ExpressConfigService } from './services/express-config.service';
import { InventoryService } from './services/inventory.service';
import { BatchDispatchService } from './services/batch-dispatch.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { BatchRespondDto, BatchListQueryDto, SlaReportQueryDto, LateOrdersQueryDto } from './dto/batch-dispatch.dto';
import { ExpressSlaService } from './services/express-sla.service';
import {
  UpdateZoneExpressDto,
  UpdateBranchExpressDto,
  CheckEligibilityQueryDto,
  ExpressZoneQueryDto,
} from './dto/express-config.dto';
import {
  ReceiveStockDto,
  WriteOffStockDto,
  AuditStockDto,
  StockQueryDto,
  AdjustmentQueryDto,
} from './dto/inventory.dto';

@ApiTags('quick-commerce')
@ApiBearerAuth()
@Controller('quick-commerce')
@UseGuards(JwtAuthGuard, RolesGuard)
export class QuickCommerceController {
  constructor(
    private readonly expressConfig: ExpressConfigService,
    private readonly inventory: InventoryService,
    private readonly batchDispatch: BatchDispatchService,
    private readonly tenantCtx: TenantContextService,
    private readonly expressSla: ExpressSlaService,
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

  // ─── Inventory ───

  @Get('inventory/branches/:branchId/stock')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Get stock levels for branch' })
  async getStock(
    @Param('branchId') branchId: string,
    @Query() query: StockQueryDto,
  ) {
    const result = await this.inventory.getStock(branchId, query.productId, query.page, query.limit);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('inventory/branches/:branchId/stock/:productId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Get single product stock' })
  async getProductStock(
    @Param('branchId') branchId: string,
    @Param('productId') productId: string,
  ) {
    return { data: await this.inventory.getStockByProduct(branchId, productId) };
  }

  @Post('inventory/branches/:branchId/receive')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Receive stock shipment' })
  async receiveStock(
    @Param('branchId') branchId: string,
    @Body() dto: ReceiveStockDto,
    @CurrentUser() user: { id: string },
  ) {
    return { data: await this.inventory.receiveStock(branchId, dto.productId, dto.quantity, user.id) };
  }

  @Post('inventory/branches/:branchId/write-off')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Write off stock' })
  async writeOffStock(
    @Param('branchId') branchId: string,
    @Body() dto: WriteOffStockDto,
    @CurrentUser() user: { id: string },
  ) {
    return { data: await this.inventory.writeOff(branchId, dto.productId, dto.quantity, dto.reason, user.id) };
  }

  @Post('inventory/branches/:branchId/audit')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Audit stock correction' })
  async auditStock(
    @Param('branchId') branchId: string,
    @Body() dto: AuditStockDto,
    @CurrentUser() user: { id: string },
  ) {
    return { data: await this.inventory.auditStock(branchId, dto.productId, dto.actualQty, user.id) };
  }

  @Get('inventory/branches/:branchId/low-stock')
  @Roles(UserRole.TENANT_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Get low-stock items' })
  async getLowStock(@Param('branchId') branchId: string) {
    return { data: await this.inventory.getLowStockItems(branchId) };
  }

  @Get('inventory/adjustments')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Get adjustment history' })
  async getAdjustments(@Query() query: AdjustmentQueryDto) {
    const result = await this.inventory.getAdjustments(query);
    return { data: result.data, meta: { total: result.total } };
  }

  // ─── Batch Dispatch ───

  @Get('batches')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'List batches' })
  async listBatches(@Query() query: BatchListQueryDto) {
    const tenantId = this.tenantCtx.getTenantId()!;
    const result = await this.batchDispatch.listBatches(tenantId, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('batches/my-batch')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Get my current batch' })
  async getMyBatch(@CurrentUser() user: { id: string }) {
    const tenantId = this.tenantCtx.getTenantId()!;
    return { data: await this.batchDispatch.getMyBatch(user.id, tenantId) };
  }

  @Get('batches/:batchId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.DRIVER)
  @ApiOperation({ summary: 'Get batch details' })
  async getBatch(@Param('batchId') batchId: string) {
    const tenantId = this.tenantCtx.getTenantId()!;
    return { data: await this.batchDispatch.getBatchById(batchId, tenantId) };
  }

  @Post('batches/:batchId/respond')
  @Roles(UserRole.DRIVER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept/reject batch' })
  async respondToBatch(
    @Param('batchId') batchId: string,
    @Body() dto: BatchRespondDto,
    @CurrentUser() user: { id: string },
  ) {
    const tenantId = this.tenantCtx.getTenantId()!;
    await this.batchDispatch.driverRespondBatch(user.id, batchId, dto.accept, tenantId);
    return { data: { success: true } };
  }

  @Post('batches/:batchId/orders/:orderId/complete')
  @Roles(UserRole.DRIVER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark order delivered in batch' })
  async completeBatchOrder(
    @Param('batchId') batchId: string,
    @Param('orderId') orderId: string,
  ) {
    const tenantId = this.tenantCtx.getTenantId()!;
    return { data: await this.batchDispatch.completeBatchOrder(batchId, orderId, tenantId) };
  }

  // ─── SLA Reports ───

  @Get('sla/report')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Express SLA compliance report' })
  async getSlaReport(@Query() query: SlaReportQueryDto) {
    return { data: await this.expressSla.getSlaReport(query.from, query.to) };
  }

  @Get('sla/late-orders')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'List late express orders' })
  async getLateOrders(@Query() query: LateOrdersQueryDto) {
    const result = await this.expressSla.getLateOrders(query.from, query.to, query.page, query.limit);
    return { data: result.data, meta: { total: result.total } };
  }
}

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
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { PrescriptionsService } from './services/prescriptions.service';
import { PharmacyOrdersService } from './services/pharmacy-orders.service';
import { PharmacyAdminService } from './services/pharmacy-admin.service';
import {
  CreatePrescriptionDto,
  ResubmitPrescriptionDto,
  RejectPrescriptionDto,
  PrescriptionListQueryDto,
} from './dto/prescription.dto';
import {
  RejectOrderRxDto,
  PendingRxOrderQueryDto,
  ControlledReportQueryDto,
} from './dto/pharmacy-order.dto';

@ApiTags('pharmacy')
@ApiBearerAuth()
@Controller('pharmacy')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PharmacyController {
  constructor(
    private readonly prescriptions: PrescriptionsService,
    private readonly pharmacyOrders: PharmacyOrdersService,
    private readonly pharmacyAdmin: PharmacyAdminService,
    private readonly prisma: PrismaService,
  ) {}

  // ─── Prescription Management ───

  @Post('prescriptions')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Upload a new prescription' })
  async createPrescription(
    @CurrentUser() user: { id: string },
    @Body() dto: CreatePrescriptionDto,
  ) {
    return { data: await this.prescriptions.create(user.id, dto) };
  }

  @Get('prescriptions')
  @Roles(UserRole.CUSTOMER, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'List prescriptions (customer: own, pharmacist: vendor-scoped)' })
  async listPrescriptions(
    @CurrentUser() user: { id: string; role: string },
    @Query() query: PrescriptionListQueryDto,
  ) {
    if (user.role === UserRole.CUSTOMER) {
      const result = await this.prescriptions.listByCustomer(user.id, query);
      return { data: result.data, meta: { total: result.total } };
    }

    const vendors = await this.prisma.vendor.findMany({
      where: { ownerId: user.id, deletedAt: null },
      select: { id: true },
    });
    const result = await this.prescriptions.listByVendor(
      vendors.map((v) => v.id),
      query,
    );
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('prescriptions/:id')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
    UserRole.TENANT_ADMIN,
  )
  @ApiOperation({ summary: 'Get prescription details' })
  async getPrescription(@Param('id') id: string) {
    return { data: await this.prescriptions.findById(id) };
  }

  @Patch('prescriptions/:id/resubmit')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Resubmit a rejected prescription (max 3 rejections)' })
  async resubmitPrescription(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: ResubmitPrescriptionDto,
  ) {
    return { data: await this.prescriptions.resubmit(id, user.id, dto) };
  }

  @Post('prescriptions/:id/verify')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Verify a prescription' })
  async verifyPrescription(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    return { data: await this.prescriptions.verify(id, user.id) };
  }

  @Post('prescriptions/:id/reject')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Reject a prescription (with reason)' })
  async rejectPrescription(
    @Param('id') id: string,
    @Body() dto: RejectPrescriptionDto,
  ) {
    return { data: await this.prescriptions.reject(id, dto) };
  }

  // ─── Order Rx Verification ───

  @Get('orders/pending-verification')
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'List orders awaiting Rx verification' })
  async listPendingRxOrders(
    @CurrentUser() user: { id: string },
    @Query() query: PendingRxOrderQueryDto,
  ) {
    const vendors = await this.prisma.vendor.findMany({
      where: { ownerId: user.id, deletedAt: null },
      select: { id: true },
    });
    const result = await this.pharmacyOrders.listPendingVerification(
      vendors.map((v) => v.id),
      query,
    );
    return { data: result.data, meta: { total: result.total } };
  }

  @Post('orders/:id/approve-rx')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Approve order after Rx review' })
  async approveOrderRx(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    return { data: await this.pharmacyOrders.approveOrderRx(id, user.id) };
  }

  @Post('orders/:id/reject-rx')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Reject order Rx (order gets cancelled)' })
  async rejectOrderRx(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: RejectOrderRxDto,
  ) {
    return { data: await this.pharmacyOrders.rejectOrderRx(id, user.id, dto) };
  }

  // ─── Admin ───

  @Get('admin/prescriptions')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List all prescriptions (admin)' })
  async adminListPrescriptions(@Query() query: PrescriptionListQueryDto) {
    const result = await this.pharmacyAdmin.listAllPrescriptions(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('admin/controlled-report')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Controlled substance report' })
  async controlledReport(@Query() query: ControlledReportQueryDto) {
    const result = await this.pharmacyAdmin.controlledSubstanceReport(query);
    return { data: result.data, meta: { total: result.total } };
  }
}

import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
  Body,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConsentType, UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from './audit.service';
import { ConsentService } from './consent.service';
import { ComplianceService } from './compliance.service';
import { AuditLogQueryDto } from './dto/audit.dto';
import { AcceptConsentDto } from './dto/consent.dto';
import { DataRequestListQueryDto } from './dto/data-request.dto';

@ApiTags('compliance')
@ApiBearerAuth()
@Controller('compliance')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ComplianceController {
  constructor(
    private readonly audit: AuditService,
    private readonly consent: ConsentService,
    private readonly compliance: ComplianceService,
  ) {}

  // ── Audit Logs ──

  @Get('audit-logs')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Query audit logs with filters' })
  async queryAuditLogs(@Query() query: AuditLogQueryDto) {
    const result = await this.audit.query(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('audit-logs/:entityType/:entityId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Get audit trail for a specific entity' })
  async getEntityTrail(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
  ) {
    return { data: (await this.audit.getEntityTrail(entityType, entityId)).data };
  }

  // ── Consent ──

  @Post('consent')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
  )
  @ApiOperation({ summary: 'Accept a consent' })
  async acceptConsent(
    @CurrentUser() user: { id: string },
    @Body() dto: AcceptConsentDto,
  ) {
    return { data: await this.consent.accept(user.id, dto) };
  }

  @Delete('consent/:type')
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
  )
  @ApiOperation({ summary: 'Revoke a consent' })
  async revokeConsent(
    @CurrentUser() user: { id: string },
    @Param('type') type: ConsentType,
  ) {
    return { data: await this.consent.revoke(user.id, type) };
  }

  @Get('consent/me')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
  )
  @ApiOperation({ summary: 'List my consent records' })
  async myConsents(@CurrentUser() user: { id: string }) {
    return { data: (await this.consent.listByUser(user.id)).data };
  }

  // ── Data Requests (GDPR) ──

  @Post('data-requests/export')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
  )
  @ApiOperation({ summary: 'Request data export (GDPR)' })
  async requestExport(@CurrentUser() user: { id: string }) {
    return { data: await this.compliance.requestExport(user.id) };
  }

  @Post('data-requests/deletion')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
  )
  @ApiOperation({ summary: 'Request data deletion (GDPR)' })
  async requestDeletion(@CurrentUser() user: { id: string }) {
    return { data: await this.compliance.requestDeletion(user.id) };
  }

  @Get('data-requests')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List data requests (admin)' })
  async listDataRequests(@Query() query: DataRequestListQueryDto) {
    const result = await this.compliance.listRequests(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Post('data-requests/:id/process')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Process a data request (admin)' })
  async processDataRequest(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    return { data: await this.compliance.processRequest(id, user.id) };
  }
}

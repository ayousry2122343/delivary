import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CorporateAccountsService } from './services/corporate-accounts.service';
import { CorporateDepartmentsService } from './services/corporate-departments.service';
import { CorporateMembersService } from './services/corporate-members.service';
import { CorporateInvoicesService } from './services/corporate-invoices.service';
import { CorporateReportsService } from './services/corporate-reports.service';
import { CorporateVendorRulesService } from './services/corporate-vendor-rules.service';
import {
  CreateCorporateAccountDto,
  UpdateCorporateAccountDto,
  UpdateCorporateAccountStatusDto,
  CorporateAccountQueryDto,
} from './dto/corporate-account.dto';
import { CreateCorporateDepartmentDto, UpdateCorporateDepartmentDto } from './dto/corporate-department.dto';
import { InviteMemberDto, LinkMemberDto, UpdateMemberDto, UpdateMemberStatusDto, MemberQueryDto } from './dto/corporate-member.dto';
import { GenerateInvoiceDto, UpdateInvoiceStatusDto, InvoiceQueryDto } from './dto/corporate-invoice.dto';
import { SpendingReportQueryDto, ExportQueryDto } from './dto/corporate-report.dto';
import { CreateVendorRuleDto } from './dto/corporate-vendor-rule.dto';
import type { Response } from 'express';

@ApiTags('corporate')
@ApiBearerAuth()
@Controller('corporate')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CorporateController {
  constructor(
    private readonly accounts: CorporateAccountsService,
    private readonly departments: CorporateDepartmentsService,
    private readonly members: CorporateMembersService,
    private readonly invoices: CorporateInvoicesService,
    private readonly reports: CorporateReportsService,
    private readonly vendorRules: CorporateVendorRulesService,
  ) {}

  // ─── Accounts ───

  @Post('accounts')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Create corporate account' })
  async createAccount(@Body() dto: CreateCorporateAccountDto) {
    return { data: await this.accounts.create(dto) };
  }

  @Get('accounts')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'List corporate accounts' })
  async listAccounts(@Query() query: CorporateAccountQueryDto) {
    const result = await this.accounts.findAll(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('accounts/:id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get corporate account detail' })
  async getAccount(
    @Param('id') id: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) {
      await this.members.requireCorpAdmin(id, user.id);
    }
    return { data: await this.accounts.findById(id) };
  }

  @Patch('accounts/:id')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Update corporate account' })
  async updateAccount(@Param('id') id: string, @Body() dto: UpdateCorporateAccountDto) {
    return { data: await this.accounts.update(id, dto) };
  }

  @Patch('accounts/:id/status')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Change corporate account status' })
  async updateAccountStatus(@Param('id') id: string, @Body() dto: UpdateCorporateAccountStatusDto) {
    return { data: await this.accounts.updateStatus(id, dto) };
  }

  // ─── Departments ───

  @Post('accounts/:accountId/departments')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Create department' })
  async createDepartment(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: CreateCorporateDepartmentDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.departments.create(accountId, dto) };
  }

  @Get('accounts/:accountId/departments')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List departments' })
  async listDepartments(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.departments.findAll(accountId) };
  }

  @Patch('accounts/:accountId/departments/:deptId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Update department' })
  async updateDepartment(
    @Param('accountId') accountId: string,
    @Param('deptId') deptId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: UpdateCorporateDepartmentDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.departments.update(accountId, deptId, dto) };
  }

  @Delete('accounts/:accountId/departments/:deptId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Deactivate department' })
  async deleteDepartment(
    @Param('accountId') accountId: string,
    @Param('deptId') deptId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.departments.deactivate(accountId, deptId) };
  }

  // ─── Members ───

  @Post('accounts/:accountId/members/invite')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Invite member by email or phone' })
  async inviteMember(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: InviteMemberDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.members.invite(accountId, dto) };
  }

  @Post('accounts/:accountId/members/link')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Link existing user by userId' })
  async linkMember(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: LinkMemberDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.members.link(accountId, dto) };
  }

  @Get('accounts/:accountId/members')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List members' })
  async listMembers(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Query() query: MemberQueryDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    const result = await this.members.findAll(accountId, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Patch('accounts/:accountId/members/:memberId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Update member' })
  async updateMember(
    @Param('accountId') accountId: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: UpdateMemberDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.members.update(accountId, memberId, dto) };
  }

  @Patch('accounts/:accountId/members/:memberId/status')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Suspend or remove member' })
  async updateMemberStatus(
    @Param('accountId') accountId: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: UpdateMemberStatusDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.members.updateStatus(accountId, memberId, dto) };
  }

  @Post('accept-invite')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Accept a pending corporate invite' })
  async acceptInvite(@CurrentUser() user: { id: string }) {
    return { data: await this.members.acceptInvite(user.id) };
  }

  // ─── Invoices ───

  @Post('accounts/:accountId/invoices/generate')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Generate monthly invoice' })
  async generateInvoice(
    @Param('accountId') accountId: string,
    @Body() dto: GenerateInvoiceDto,
  ) {
    return { data: await this.invoices.generate(accountId, dto) };
  }

  @Get('accounts/:accountId/invoices')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List invoices' })
  async listInvoices(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Query() query: InvoiceQueryDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    const result = await this.invoices.findAll(accountId, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('accounts/:accountId/invoices/:invoiceId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get invoice detail' })
  async getInvoice(
    @Param('accountId') accountId: string,
    @Param('invoiceId') invoiceId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.invoices.findById(accountId, invoiceId) };
  }

  @Patch('accounts/:accountId/invoices/:invoiceId/status')
  @Roles(UserRole.TENANT_ADMIN)
  @ApiOperation({ summary: 'Update invoice status' })
  async updateInvoiceStatus(
    @Param('accountId') accountId: string,
    @Param('invoiceId') invoiceId: string,
    @Body() dto: UpdateInvoiceStatusDto,
  ) {
    return { data: await this.invoices.updateStatus(accountId, invoiceId, dto) };
  }

  @Get('accounts/:accountId/invoices/:invoiceId/statement')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get invoice statement' })
  async getStatement(
    @Param('accountId') accountId: string,
    @Param('invoiceId') invoiceId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.invoices.getStatement(accountId, invoiceId) };
  }

  // ─── Reports ───

  @Get('accounts/:accountId/reports/spending')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Spending report' })
  async spendingReport(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Query() query: SpendingReportQueryDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.reports.spending(accountId, query) };
  }

  @Get('accounts/:accountId/reports/budget-utilization')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Budget utilization report' })
  async budgetUtilization(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.reports.budgetUtilization(accountId) };
  }

  @Get('accounts/:accountId/reports/top-items')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Top ordered items/vendors' })
  async topItems(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Query() query: SpendingReportQueryDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.reports.topItems(accountId, query) };
  }

  @Get('accounts/:accountId/reports/export')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'CSV export' })
  async exportCsv(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Query() query: ExportQueryDto,
    @Res() res: Response,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    const csv = await this.reports.exportCsv(accountId, query);
    res.set({ 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename=corporate-spending.csv' });
    res.send(csv);
  }

  // ─── Vendor Rules ───

  @Post('accounts/:accountId/vendor-rules')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Add vendor rule' })
  async addVendorRule(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
    @Body() dto: CreateVendorRuleDto,
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.vendorRules.create(accountId, dto) };
  }

  @Get('accounts/:accountId/vendor-rules')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List vendor rules' })
  async listVendorRules(
    @Param('accountId') accountId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    return { data: await this.vendorRules.findAll(accountId) };
  }

  @Delete('accounts/:accountId/vendor-rules/:ruleId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Remove vendor rule' })
  async removeVendorRule(
    @Param('accountId') accountId: string,
    @Param('ruleId') ruleId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (user.role === UserRole.CUSTOMER) await this.members.requireCorpAdmin(accountId, user.id);
    await this.vendorRules.remove(accountId, ruleId);
    return { data: { deleted: true } };
  }
}

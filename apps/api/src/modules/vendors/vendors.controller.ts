import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { VendorsService } from './services/vendors.service';
import { BranchesService } from './services/branches.service';
import {
  CreateVendorDto,
  UpdateVendorDto,
  VendorListQueryDto,
} from './dto/vendor.dto';
import { CreateBranchDto, UpdateBranchDto, WorkingHoursDto } from './dto/branch.dto';

@ApiTags('vendors')
@ApiBearerAuth()
@Controller('vendors')
@UseGuards(JwtAuthGuard, RolesGuard)
export class VendorsController {
  constructor(
    private readonly vendors: VendorsService,
    private readonly branches: BranchesService,
  ) {}

  // ─── Vendor CRUD ───

  @Post()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a new vendor' })
  async createVendor(@Body() dto: CreateVendorDto) {
    return { data: await this.vendors.create(dto) };
  }

  @Get()
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.TENANT_COUNTRY_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
    UserRole.SUPPORT_AGENT,
  )
  @ApiOperation({ summary: 'List vendors (paginated, filterable)' })
  async listVendors(@Query() query: VendorListQueryDto) {
    const result = await this.vendors.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get(':id')
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.TENANT_COUNTRY_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
    UserRole.VENDOR_OWNER,
    UserRole.SUPPORT_AGENT,
  )
  @ApiOperation({ summary: 'Get vendor by ID' })
  async getVendor(@Param('id') id: string) {
    return { data: await this.vendors.findById(id) };
  }

  @Patch(':id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Update vendor' })
  async updateVendor(@Param('id') id: string, @Body() dto: UpdateVendorDto) {
    return { data: await this.vendors.update(id, dto) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Soft-delete vendor' })
  async deleteVendor(@Param('id') id: string) {
    await this.vendors.softDelete(id);
  }

  // ─── Branch CRUD ───

  @Post(':vendorId/branches')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Add a branch to a vendor' })
  async createBranch(@Param('vendorId') vendorId: string, @Body() dto: CreateBranchDto) {
    return { data: await this.branches.create(vendorId, dto) };
  }

  @Get(':vendorId/branches')
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.TENANT_COUNTRY_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
  )
  @ApiOperation({ summary: 'List branches for a vendor' })
  async listBranches(@Param('vendorId') vendorId: string) {
    return { data: await this.branches.listByVendor(vendorId) };
  }

  @Get(':vendorId/branches/:branchId')
  @ApiOperation({ summary: 'Get branch by ID' })
  async getBranch(@Param('vendorId') vendorId: string, @Param('branchId') branchId: string) {
    return { data: await this.branches.findById(vendorId, branchId) };
  }

  @Patch(':vendorId/branches/:branchId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Update branch' })
  async updateBranch(
    @Param('vendorId') vendorId: string,
    @Param('branchId') branchId: string,
    @Body() dto: UpdateBranchDto,
  ) {
    return { data: await this.branches.update(vendorId, branchId, dto) };
  }

  @Put(':vendorId/branches/:branchId/working-hours')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Set working hours for a branch (replace all)' })
  async setWorkingHours(
    @Param('vendorId') vendorId: string,
    @Param('branchId') branchId: string,
    @Body() hours: WorkingHoursDto[],
  ) {
    return { data: await this.branches.setWorkingHours(vendorId, branchId, hours) };
  }

  @Delete(':vendorId/branches/:branchId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Soft-delete branch' })
  async deleteBranch(@Param('vendorId') vendorId: string, @Param('branchId') branchId: string) {
    await this.branches.softDelete(vendorId, branchId);
  }
}

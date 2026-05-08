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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { DriversService } from './services/drivers.service';
import { VehiclesService } from './services/vehicles.service';
import { DocumentsService } from './services/documents.service';
import { ShiftsService } from './services/shifts.service';
import {
  CreateDriverProfileDto,
  UpdateDriverProfileDto,
  UpdateLocationDto,
  ToggleAvailabilityDto,
  DriverListQueryDto,
} from './dto/driver.dto';
import { CreateVehicleDto, UpdateVehicleDto } from './dto/vehicle.dto';
import { UploadDocumentDto, ReviewDocumentDto } from './dto/document.dto';
import { StartShiftDto, ShiftListQueryDto } from './dto/shift.dto';

@ApiTags('drivers')
@ApiBearerAuth()
@Controller('drivers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DriversController {
  constructor(
    private readonly drivers: DriversService,
    private readonly vehicles: VehiclesService,
    private readonly documents: DocumentsService,
    private readonly shifts: ShiftsService,
  ) {}

  // ─── Admin Endpoints ───

  @Post()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Create driver profile for a user' })
  async createDriver(@Body() dto: CreateDriverProfileDto) {
    return { data: await this.drivers.create(dto) };
  }

  @Get()
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'List all drivers (paginated, filterable)' })
  async listDrivers(@Query() query: DriverListQueryDto) {
    const result = await this.drivers.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get(':id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Get driver profile by ID' })
  async getDriver(@Param('id') id: string) {
    return { data: await this.drivers.findById(id) };
  }

  @Patch(':id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Update driver profile (admin)' })
  async updateDriver(@Param('id') id: string, @Body() dto: UpdateDriverProfileDto) {
    return { data: await this.drivers.updateProfile(id, dto) };
  }

  @Post(':id/documents/:docId/review')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Review driver document (approve/reject)' })
  async reviewDocument(
    @CurrentUser() user: { id: string },
    @Param('id') _id: string,
    @Param('docId') docId: string,
    @Body() dto: ReviewDocumentDto,
  ) {
    return { data: await this.documents.review(docId, dto, user.id) };
  }

  // ─── Driver Self-service Endpoints ───

  @Get('me/profile')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Get my driver profile' })
  async getMyProfile(@CurrentUser() user: { id: string }) {
    return { data: await this.drivers.findByUserId(user.id) };
  }

  @Put('me/location')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Update my GPS location' })
  async updateMyLocation(
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateLocationDto,
  ) {
    const profile = await this.drivers.findByUserId(user.id);
    return { data: await this.drivers.updateLocation(profile.id, dto) };
  }

  @Put('me/availability')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Toggle availability (online/offline/busy)' })
  async toggleMyAvailability(
    @CurrentUser() user: { id: string },
    @Body() dto: ToggleAvailabilityDto,
  ) {
    const profile = await this.drivers.findByUserId(user.id);
    return { data: await this.drivers.toggleAvailability(profile.id, dto) };
  }

  // ─── Driver Vehicle Endpoints ───

  @Post('me/vehicles')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Add a vehicle' })
  async addVehicle(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateVehicleDto,
  ) {
    const profile = await this.drivers.findByUserId(user.id);
    return { data: await this.vehicles.create(profile.id, dto) };
  }

  @Patch('me/vehicles/:vehicleId')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Update a vehicle' })
  async updateVehicle(
    @CurrentUser() user: { id: string },
    @Param('vehicleId') vehicleId: string,
    @Body() dto: UpdateVehicleDto,
  ) {
    const profile = await this.drivers.findByUserId(user.id);
    return { data: await this.vehicles.update(profile.id, vehicleId, dto) };
  }

  @Delete('me/vehicles/:vehicleId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Remove a vehicle' })
  async removeVehicle(
    @CurrentUser() user: { id: string },
    @Param('vehicleId') vehicleId: string,
  ) {
    const profile = await this.drivers.findByUserId(user.id);
    await this.vehicles.remove(profile.id, vehicleId);
  }

  // ─── Driver Document Endpoints ───

  @Post('me/documents')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Upload a document' })
  async uploadDocument(
    @CurrentUser() user: { id: string },
    @Body() dto: UploadDocumentDto,
  ) {
    const profile = await this.drivers.findByUserId(user.id);
    return { data: await this.documents.upload(profile.id, dto) };
  }

  // ─── Driver Shift Endpoints ───

  @Post('me/shifts/start')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Start a new shift' })
  async startShift(
    @CurrentUser() user: { id: string },
    @Body() dto: StartShiftDto,
  ) {
    const profile = await this.drivers.findByUserId(user.id);
    return { data: await this.shifts.startShift(profile.id, dto) };
  }

  @Post('me/shifts/end')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'End current shift' })
  async endShift(@CurrentUser() user: { id: string }) {
    const profile = await this.drivers.findByUserId(user.id);
    return { data: await this.shifts.endShift(profile.id) };
  }

  @Get('me/shifts')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'List my shift history' })
  async listMyShifts(
    @CurrentUser() user: { id: string },
    @Query() query: ShiftListQueryDto,
  ) {
    const profile = await this.drivers.findByUserId(user.id);
    const result = await this.shifts.listShifts(profile.id, query);
    return { data: result.data, meta: { total: result.total } };
  }
}

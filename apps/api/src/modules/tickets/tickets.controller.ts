import {
  Controller,
  Post,
  Get,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { TicketsService } from './tickets.service';
import {
  CreateTicketDto,
  TicketListQueryDto,
  AssignTicketDto,
  UpdatePriorityDto,
} from './dto/ticket.dto';

interface AuthUser {
  id: string;
  tenantId: string | null;
  role: string;
}

@ApiTags('support')
@ApiBearerAuth()
@Controller('support/tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Post()
  @Roles(UserRole.CUSTOMER, UserRole.DRIVER, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Create a support ticket' })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTicketDto,
  ) {
    return { data: await this.tickets.create(user.id, dto) };
  }

  @Get()
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.SUPPORT_AGENT,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'List tickets (role-filtered)' })
  async list(
    @CurrentUser() user: AuthUser,
    @Query() query: TicketListQueryDto,
  ) {
    const result = await this.tickets.list(user, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get(':id')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.SUPPORT_AGENT,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Get ticket detail' })
  async findOne(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.findOneWithAccessCheck(id, user) };
  }

  @Patch(':id/assign')
  @Roles(UserRole.TENANT_ADMIN, UserRole.SUPPORT_AGENT)
  @ApiOperation({ summary: 'Assign ticket to agent/admin' })
  async assign(
    @Param('id') id: string,
    @Body() dto: AssignTicketDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.assign(id, dto, user) };
  }

  @Patch(':id/escalate')
  @Roles(UserRole.SUPPORT_AGENT)
  @ApiOperation({ summary: 'Escalate ticket' })
  async escalate(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.escalate(id, user) };
  }

  @Patch(':id/resolve')
  @Roles(UserRole.TENANT_ADMIN, UserRole.SUPPORT_AGENT)
  @ApiOperation({ summary: 'Resolve ticket' })
  async resolve(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.resolve(id, user) };
  }

  @Patch(':id/close')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.SUPPORT_AGENT,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Close ticket' })
  async close(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.close(id, user) };
  }

  @Patch(':id/priority')
  @Roles(UserRole.TENANT_ADMIN, UserRole.SUPPORT_AGENT)
  @ApiOperation({ summary: 'Update ticket priority' })
  async updatePriority(
    @Param('id') id: string,
    @Body() dto: UpdatePriorityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.tickets.updatePriority(id, dto, user) };
  }
}

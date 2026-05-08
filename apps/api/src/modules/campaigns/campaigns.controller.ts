import {
  Controller,
  Post,
  Get,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CampaignsService } from './campaigns.service';
import {
  CreateCampaignDto,
  UpdateCampaignDto,
  ScheduleCampaignDto,
  CampaignListQueryDto,
} from './dto/campaign.dto';

interface AuthUser {
  id: string;
  tenantId: string | null;
  role: string;
}

@ApiTags('marketing')
@ApiBearerAuth()
@Controller('marketing/campaigns')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
export class CampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Post()
  @ApiOperation({ summary: 'Create campaign (DRAFT)' })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCampaignDto,
  ) {
    return { data: await this.campaigns.create(user.id, dto) };
  }

  @Get()
  @ApiOperation({ summary: 'List campaigns' })
  async list(@Query() query: CampaignListQueryDto) {
    const result = await this.campaigns.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get campaign detail' })
  async findOne(@Param('id') id: string) {
    return { data: await this.campaigns.findOne(id) };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update draft campaign' })
  async update(@Param('id') id: string, @Body() dto: UpdateCampaignDto) {
    return { data: await this.campaigns.update(id, dto) };
  }

  @Post(':id/schedule')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Schedule campaign' })
  async schedule(@Param('id') id: string, @Body() dto: ScheduleCampaignDto) {
    return { data: await this.campaigns.schedule(id, dto) };
  }

  @Post(':id/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send campaign immediately' })
  async send(@Param('id') id: string) {
    return { data: await this.campaigns.send(id) };
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel scheduled campaign' })
  async cancel(@Param('id') id: string) {
    return { data: await this.campaigns.cancel(id) };
  }
}

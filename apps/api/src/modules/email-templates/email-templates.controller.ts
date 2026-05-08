import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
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
import { EmailTemplatesService } from './email-templates.service';
import {
  CreateEmailTemplateDto,
  UpdateEmailTemplateDto,
  PreviewEmailTemplateDto,
  EmailTemplateListQueryDto,
} from './dto/email-template.dto';

@ApiTags('marketing')
@ApiBearerAuth()
@Controller('marketing/email-templates')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
export class EmailTemplatesController {
  constructor(private readonly templates: EmailTemplatesService) {}

  @Post()
  @ApiOperation({ summary: 'Create email template' })
  async create(@Body() dto: CreateEmailTemplateDto) {
    return { data: await this.templates.create(dto) };
  }

  @Get()
  @ApiOperation({ summary: 'List email templates' })
  async list(@Query() query: EmailTemplateListQueryDto) {
    const result = await this.templates.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get email template detail' })
  async findOne(@Param('id') id: string) {
    return { data: await this.templates.findOne(id) };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update email template' })
  async update(@Param('id') id: string, @Body() dto: UpdateEmailTemplateDto) {
    return { data: await this.templates.update(id, dto) };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete email template' })
  async remove(@Param('id') id: string) {
    return { data: await this.templates.remove(id) };
  }

  @Post(':id/preview')
  @ApiOperation({ summary: 'Preview template with sample variables' })
  async preview(@Param('id') id: string, @Body() dto: PreviewEmailTemplateDto) {
    return { data: await this.templates.preview(id, dto) };
  }
}

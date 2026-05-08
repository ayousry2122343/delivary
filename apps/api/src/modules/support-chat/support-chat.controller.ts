import {
  Controller,
  Post,
  Get,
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
import { SupportChatService } from './support-chat.service';
import { CreateTicketMessageDto, MessageListQueryDto } from './dto/ticket-message.dto';

interface AuthUser {
  id: string;
  tenantId: string | null;
  role: string;
}

@ApiTags('support')
@ApiBearerAuth()
@Controller('support/tickets/:ticketId/messages')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SupportChatController {
  constructor(private readonly chat: SupportChatService) {}

  @Post()
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.SUPPORT_AGENT,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Add a message to a ticket' })
  async addMessage(
    @Param('ticketId') ticketId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTicketMessageDto,
  ) {
    return { data: await this.chat.addMessage(ticketId, user, dto) };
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
  @ApiOperation({ summary: 'List messages for a ticket' })
  async listMessages(
    @Param('ticketId') ticketId: string,
    @CurrentUser() user: AuthUser,
    @Query() query: MessageListQueryDto,
  ) {
    const result = await this.chat.listMessages(ticketId, user, query);
    return { data: result.data, meta: { total: result.total } };
  }
}

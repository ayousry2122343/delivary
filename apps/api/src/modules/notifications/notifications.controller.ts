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
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';
import {
  CreateNotificationDto,
  BulkNotificationDto,
  NotificationListQueryDto,
} from './dto/notification.dto';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  // ─── User endpoints ───

  @Get()
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'List my notifications' })
  async list(
    @CurrentUser() user: { id: string },
    @Query() query: NotificationListQueryDto,
  ) {
    const result = await this.notifications.findByUser(user.id, query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('unread-count')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Get unread notification count' })
  async unreadCount(@CurrentUser() user: { id: string }) {
    return { data: await this.notifications.getUnreadCount(user.id) };
  }

  @Patch(':id/read')
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Mark notification as read' })
  async markAsRead(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    return { data: await this.notifications.markAsRead(id, user.id) };
  }

  @Patch('read-all')
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Mark all notifications as read' })
  async markAllAsRead(@CurrentUser() user: { id: string }) {
    return { data: await this.notifications.markAllAsRead(user.id) };
  }

  @Delete(':id')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.DRIVER,
    UserRole.VENDOR_OWNER,
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
  )
  @ApiOperation({ summary: 'Delete a notification' })
  async delete(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    return { data: await this.notifications.delete(id, user.id) };
  }

  // ─── Admin endpoints ───

  @Post('admin/send')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Send notification to a user (admin)' })
  async adminSend(@Body() dto: CreateNotificationDto) {
    return { data: await this.notifications.create(dto) };
  }

  @Post('admin/broadcast')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Broadcast notification to multiple users (admin)' })
  async adminBroadcast(@Body() dto: BulkNotificationDto) {
    return { data: await this.notifications.createBulk(dto) };
  }
}

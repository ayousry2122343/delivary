import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { DeviceToken } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { DeviceResponseDto, RegisterDeviceDto } from './dto/device.dto';

@ApiTags('auth')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('auth/devices')
export class DevicesController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a push notification device' })
  async register(
    @CurrentUser() user: { id: string; tenantId: string | null },
    @Body() dto: RegisterDeviceDto,
  ): Promise<DeviceResponseDto> {
    const device = await this.prisma.deviceToken.upsert({
      where: { userId_pushToken: { userId: user.id, pushToken: dto.pushToken } },
      update: {
        platform: dto.platform,
        deviceId: dto.deviceId ?? null,
        appVersion: dto.appVersion ?? null,
      },
      create: {
        tenantId: user.tenantId,
        userId: user.id,
        platform: dto.platform,
        pushToken: dto.pushToken,
        deviceId: dto.deviceId ?? null,
        appVersion: dto.appVersion ?? null,
      },
    });
    return this.toDto(device);
  }

  @Get()
  @ApiOperation({ summary: 'List my registered devices' })
  async list(@CurrentUser() user: { id: string }): Promise<DeviceResponseDto[]> {
    const devices = await this.prisma.deviceToken.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
    return devices.map((d) => this.toDto(d));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unregister a device by id' })
  async unregister(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ): Promise<void> {
    // deleteMany ensures we only delete if ownership matches; silent if not found.
    await this.prisma.deviceToken.deleteMany({
      where: { id, userId: user.id },
    });
  }

  private toDto(d: DeviceToken): DeviceResponseDto {
    return {
      id: d.id,
      platform: d.platform,
      deviceId: d.deviceId,
      appVersion: d.appVersion,
      createdAt: d.createdAt.toISOString(),
    };
  }
}

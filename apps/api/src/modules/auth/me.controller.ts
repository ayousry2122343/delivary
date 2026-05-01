import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { User } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { MeResponseDto, UpdateMeDto } from './dto/me.dto';

@ApiTags('auth')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('auth/me')
export class MeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Get current user profile' })
  async getMe(@CurrentUser() user: { id: string }): Promise<MeResponseDto> {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    return this.toDto(u);
  }

  @Patch()
  @ApiOperation({ summary: 'Update current user profile' })
  async updateMe(
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateMeDto,
  ): Promise<MeResponseDto> {
    const data: Record<string, unknown> = {};
    if (dto.fullName !== undefined) data.fullName = dto.fullName;
    if (dto.locale !== undefined) data.locale = dto.locale;
    if (dto.email !== undefined) {
      data.email = dto.email;
      data.emailVerified = false;
    }
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data,
    });
    return this.toDto(updated);
  }

  private toDto(u: User): MeResponseDto {
    return {
      id: u.id,
      tenantId: u.tenantId,
      phone: u.phone,
      phoneVerified: u.phoneVerified,
      email: u.email,
      emailVerified: u.emailVerified,
      fullName: u.fullName,
      role: u.role,
      locale: u.locale,
      countryCode: u.countryCode,
      status: u.status,
      createdAt: u.createdAt.toISOString(),
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    };
  }
}

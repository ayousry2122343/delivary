import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsEmail,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CorporateMemberRole, CorporateMemberStatus } from '@prisma/client';

export class InviteMemberDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  inviteEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  invitePhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ enum: CorporateMemberRole, default: CorporateMemberRole.MEMBER })
  @IsOptional()
  @IsEnum(CorporateMemberRole)
  role?: CorporateMemberRole;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  dailySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  weeklySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlySpendingLimit?: number;
}

export class LinkMemberDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ enum: CorporateMemberRole, default: CorporateMemberRole.MEMBER })
  @IsOptional()
  @IsEnum(CorporateMemberRole)
  role?: CorporateMemberRole;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  dailySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  weeklySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlySpendingLimit?: number;
}

export class UpdateMemberDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ enum: CorporateMemberRole })
  @IsOptional()
  @IsEnum(CorporateMemberRole)
  role?: CorporateMemberRole;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  dailySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  weeklySpendingLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlySpendingLimit?: number;
}

export class UpdateMemberStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED', 'REMOVED'] })
  @IsEnum(CorporateMemberStatus)
  status!: CorporateMemberStatus;
}

export class MemberQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ enum: CorporateMemberStatus })
  @IsOptional()
  @IsEnum(CorporateMemberStatus)
  status?: CorporateMemberStatus;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  limit?: number;
}

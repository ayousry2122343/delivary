import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateMeDto {
  @ApiPropertyOptional({ example: 'Ahmed Yousry' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional({ example: 'ahmed@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: 'ar' })
  @IsOptional()
  @IsString()
  @IsIn(['ar', 'en'])
  locale?: string;
}

export class MeResponseDto {
  id!: string;
  tenantId!: string | null;
  phone!: string | null;
  phoneVerified!: boolean;
  email!: string | null;
  emailVerified!: boolean;
  fullName!: string | null;
  role!: string;
  locale!: string;
  countryCode!: string | null;
  status!: string;
  createdAt!: string;
  lastLoginAt!: string | null;
}

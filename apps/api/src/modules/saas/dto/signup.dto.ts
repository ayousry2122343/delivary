import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TenantPlanTier } from '@prisma/client';

export class SaasSignupDto {
  @ApiProperty({ example: 'Acme Delivery' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  companyName!: string;

  @ApiProperty({ example: 'acme', description: 'URL-safe slug, lowercase letters/digits/hyphens' })
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  @Matches(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, {
    message: 'Slug must be lowercase letters/digits with optional hyphens (e.g., "acme-co")',
  })
  slug!: string;

  @ApiProperty({ example: 'admin@acme.com' })
  @IsEmail()
  adminEmail!: string;

  @ApiProperty({ example: 'StrongPass123' })
  @IsString()
  @MinLength(8)
  adminPassword!: string;

  @ApiPropertyOptional({ example: 'Ahmed Yousry' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  adminFullName?: string;

  @ApiPropertyOptional({ enum: TenantPlanTier, default: TenantPlanTier.STARTER })
  @IsOptional()
  @IsIn(Object.values(TenantPlanTier))
  planTier?: TenantPlanTier;
}

export class SaasSignupTenantDto {
  id!: string;
  slug!: string;
  name!: string;
  status!: string;
  trialEndsAt!: string;
}

export class SaasSignupAdminDto {
  id!: string;
  email!: string;
  role!: string;
}

export class SaasSignupResponseDto {
  tenant!: SaasSignupTenantDto;
  admin!: SaasSignupAdminDto;
  accessToken!: string;
  refreshToken!: string;
}

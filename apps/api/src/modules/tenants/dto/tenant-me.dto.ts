import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateTenantDto {
  @ApiPropertyOptional({ example: 'Acme Delivery Co.' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    example: { logo_url: 'https://...', primary_color: '#FF0000', accent_color: '#00FF00' },
  })
  @IsOptional()
  @IsObject()
  branding?: Record<string, unknown>;

  @ApiPropertyOptional({
    example: { default_language: 'ar', default_country: 'EG' },
  })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

export class TenantMeSubscriptionDto {
  status!: string;
  planTier!: string;
  currentPeriodEnd!: string;
  trialEndsAt!: string | null;
}

export class TenantMeResponseDto {
  id!: string;
  slug!: string;
  name!: string;
  status!: string;
  planTier!: string;
  trialEndsAt!: string | null;
  customDomain!: string | null;
  branding!: Record<string, unknown>;
  config!: Record<string, unknown>;
  subscription!: TenantMeSubscriptionDto | null;
  createdAt!: string;
}

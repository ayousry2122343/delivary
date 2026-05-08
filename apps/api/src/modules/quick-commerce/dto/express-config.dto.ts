import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsNumber, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateZoneExpressDto {
  @ApiProperty()
  @IsBoolean()
  isExpressEnabled!: boolean;

  @ApiPropertyOptional({ description: 'Max express delivery radius in km' })
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Type(() => Number)
  expressMaxRadiusKm?: number;

  @ApiPropertyOptional({ description: 'Override express fee for this zone' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  expressFeeOverride?: number;
}

export class UpdateBranchExpressDto {
  @ApiProperty()
  @IsBoolean()
  isExpressEnabled!: boolean;

  @ApiPropertyOptional({ description: 'Express delivery SLA in minutes', default: 30 })
  @IsOptional()
  @IsNumber()
  @Min(5)
  @Type(() => Number)
  expressDeliveryMins?: number;

  @ApiPropertyOptional({ description: 'Express surcharge amount' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  expressSurcharge?: number;
}

export class CheckEligibilityQueryDto {
  @ApiProperty()
  @IsString()
  branchId!: string;

  @ApiProperty()
  @IsNumber()
  @Type(() => Number)
  lat!: number;

  @ApiProperty()
  @IsNumber()
  @Type(() => Number)
  lng!: number;
}

export class ExpressZoneQueryDto {
  @ApiProperty()
  @IsString()
  cityId!: string;
}

export interface EligibilityResult {
  eligible: boolean;
  reason?: string;
  surcharge?: number;
  estimatedMins?: number;
}

export interface ExpressZoneResponseDto {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  isExpressEnabled: boolean;
  expressMaxRadiusKm: number | null;
  expressFeeOverride: number | null;
  baseDeliveryFee: number;
}

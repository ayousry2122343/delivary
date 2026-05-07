import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsNumber,
  MaxLength,
  MinLength,
  Min,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BranchStatus, DayOfWeek } from '@prisma/client';

export class WorkingHoursDto {
  @ApiProperty({ enum: DayOfWeek })
  @IsEnum(DayOfWeek)
  day!: DayOfWeek;

  @ApiProperty({ example: '09:00' })
  @IsString()
  openTime!: string;

  @ApiProperty({ example: '23:00' })
  @IsString()
  closeTime!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isClosed?: boolean;
}

export class CreateBranchDto {
  @ApiProperty({ example: 'Main Branch' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameEn!: string;

  @ApiProperty({ example: 'الفرع الرئيسي' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameAr!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ example: 30.0444 })
  @IsNumber()
  @Type(() => Number)
  latitude!: number;

  @ApiProperty({ example: 31.2357 })
  @IsNumber()
  @Type(() => Number)
  longitude!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deliveryZoneId?: string;

  @ApiPropertyOptional({ default: 30 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  avgPrepTimeMins?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional({ type: [WorkingHoursDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkingHoursDto)
  workingHours?: WorkingHoursDto[];
}

export class UpdateBranchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ enum: BranchStatus })
  @IsOptional()
  @IsEnum(BranchStatus)
  status?: BranchStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  longitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deliveryZoneId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  avgPrepTimeMins?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class BranchResponseDto {
  id!: string;
  vendorId!: string;
  nameEn!: string;
  nameAr!: string;
  addressEn!: string | null;
  addressAr!: string | null;
  phone!: string | null;
  status!: string;
  latitude!: number;
  longitude!: number;
  deliveryZoneId!: string | null;
  avgPrepTimeMins!: number;
  isDefault!: boolean;
  workingHours!: WorkingHoursResponseDto[];
  createdAt!: string;
}

export class WorkingHoursResponseDto {
  id!: string;
  day!: string;
  openTime!: string;
  closeTime!: string;
  isClosed!: boolean;
}

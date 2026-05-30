import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DriverStatus, DriverAvailability } from '@prisma/client';

export class CreateDriverProfileDto {
  @ApiProperty({ description: 'User ID to create driver profile for' })
  @IsString()
  userId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  zoneId?: string;
}

export class UpdateDriverProfileDto {
  @ApiPropertyOptional({ enum: DriverStatus })
  @IsOptional()
  @IsEnum(DriverStatus)
  status?: DriverStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  zoneId?: string;
}

export class UpdateLocationDto {
  @ApiProperty({ example: 30.0444 })
  @IsNumber()
  @Type(() => Number)
  latitude!: number;

  @ApiProperty({ example: 31.2357 })
  @IsNumber()
  @Type(() => Number)
  longitude!: number;
}

export class ToggleAvailabilityDto {
  @ApiProperty({ enum: DriverAvailability })
  @IsEnum(DriverAvailability)
  availability!: DriverAvailability;
}

export class DriverListQueryDto {
  @ApiPropertyOptional({ enum: DriverStatus })
  @IsOptional()
  @IsEnum(DriverStatus)
  status?: DriverStatus;

  @ApiPropertyOptional({ enum: DriverAvailability })
  @IsOptional()
  @IsEnum(DriverAvailability)
  availability?: DriverAvailability;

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
  @Max(100)
  limit?: number;
}

export class DriverProfileResponseDto {
  id!: string;
  tenantId!: string;
  userId!: string;
  status!: string;
  availability!: string;
  currentLat!: number | null;
  currentLng!: number | null;
  lastLocationAt!: string | null;
  zoneId!: string | null;
  totalDeliveries!: number;
  averageRating!: number | null;
  totalRatings!: number;
  acceptanceRate!: number | null;
  completionRate!: number | null;
  onboardedAt!: string | null;
  createdAt!: string;
  updatedAt!: string;
  user?: DriverUserSummary;
  vehicles?: VehicleResponseSummary[];
  documents?: DocumentResponseSummary[];
}

class DriverUserSummary {
  fullName!: string | null;
  phone!: string | null;
  email!: string | null;
}

class VehicleResponseSummary {
  id!: string;
  type!: string;
  plateNumber!: string;
  brand!: string | null;
  model!: string | null;
  color!: string | null;
  year!: number | null;
  isActive!: boolean;
}

class DocumentResponseSummary {
  id!: string;
  type!: string;
  status!: string;
  fileUrl!: string;
  reviewedBy!: string | null;
  reviewNote!: string | null;
  expiresAt!: string | null;
  createdAt!: string;
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsBoolean,
  IsEnum,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DispatchStatus } from '@prisma/client';

export class CreateDispatchDto {
  @ApiProperty({ description: 'Order ID to dispatch' })
  @IsString()
  orderId!: string;
}

export class DriverRespondDto {
  @ApiProperty({ description: 'Assignment ID' })
  @IsString()
  assignmentId!: string;

  @ApiProperty({ description: 'Accept or reject the assignment' })
  @IsBoolean()
  accept!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class ManualAssignDto {
  @ApiProperty()
  @IsString()
  orderId!: string;

  @ApiProperty()
  @IsString()
  driverId!: string;
}

export class DispatchListQueryDto {
  @ApiPropertyOptional({ enum: DispatchStatus })
  @IsOptional()
  @IsEnum(DispatchStatus)
  status?: DispatchStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  orderId?: string;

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

export class DispatchResponseDto {
  id!: string;
  tenantId!: string;
  orderId!: string;
  driverId!: string | null;
  status!: string;
  attempt!: number;
  distanceKm!: number | null;
  offeredAt!: string | null;
  respondedAt!: string | null;
  expiresAt!: string | null;
  note!: string | null;
  createdAt!: string;
  updatedAt!: string;
  driver!: {
    id: string;
    userId: string;
    availability: string;
    currentLat: number | null;
    currentLng: number | null;
  } | null;
}

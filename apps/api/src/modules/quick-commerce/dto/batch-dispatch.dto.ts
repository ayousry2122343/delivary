import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsNumber, IsEnum, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { BatchStatus } from '@prisma/client';

export class BatchRespondDto {
  @ApiProperty()
  @IsBoolean()
  accept!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class BatchListQueryDto {
  @ApiPropertyOptional({ enum: BatchStatus })
  @IsOptional()
  @IsEnum(BatchStatus)
  status?: BatchStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  zoneId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number;
}

export class SlaReportQueryDto {
  @ApiProperty({ description: 'ISO date string' })
  @IsString()
  from!: string;

  @ApiProperty({ description: 'ISO date string' })
  @IsString()
  to!: string;
}

export class LateOrdersQueryDto {
  @ApiProperty()
  @IsString()
  from!: string;

  @ApiProperty()
  @IsString()
  to!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number;
}

export interface BatchResponseDto {
  id: string;
  tenantId: string;
  driverId: string | null;
  zoneId: string;
  status: BatchStatus;
  maxOrders: number;
  orderCount: number;
  routeJson: unknown;
  assignedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BatchDetailResponseDto extends BatchResponseDto {
  orders: {
    orderId: string;
    orderNumber: string;
    status: string;
    deliveryLat: number | null;
    deliveryLng: number | null;
    sequence: number;
  }[];
  driver: {
    id: string;
    userId: string;
    currentLat: number | null;
    currentLng: number | null;
  } | null;
}

export interface SlaReportResponseDto {
  totalExpress: number;
  onTime: number;
  late: number;
  complianceRate: number;
}

export interface LateOrderResponseDto {
  orderId: string;
  orderNumber: string;
  branchId: string | null;
  expressDeadlineAt: string;
  deliveredAt: string;
  lateByMins: number;
}

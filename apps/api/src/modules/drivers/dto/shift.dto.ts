import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsNumber, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class StartShiftDto {
  @ApiPropertyOptional({ description: 'Delivery zone ID to operate in' })
  @IsOptional()
  @IsString()
  zoneId?: string;
}

export class ShiftListQueryDto {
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

export class ShiftResponseDto {
  id!: string;
  driverId!: string;
  zoneId!: string | null;
  startedAt!: string;
  endedAt!: string | null;
  earnings!: number;
  trips!: number;
  createdAt!: string;
}

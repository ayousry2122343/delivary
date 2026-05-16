import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsEnum, IsNumber, IsDateString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { CorporateInvoiceStatus } from '@prisma/client';

export class GenerateInvoiceDto {
  @ApiProperty({ description: 'Period start ISO date' })
  @IsDateString()
  periodStart!: string;

  @ApiProperty({ description: 'Period end ISO date' })
  @IsDateString()
  periodEnd!: string;
}

export class UpdateInvoiceStatusDto {
  @ApiProperty({ enum: CorporateInvoiceStatus })
  @IsEnum(CorporateInvoiceStatus)
  status!: CorporateInvoiceStatus;
}

export class InvoiceQueryDto {
  @ApiPropertyOptional({ enum: CorporateInvoiceStatus })
  @IsOptional()
  @IsEnum(CorporateInvoiceStatus)
  status?: CorporateInvoiceStatus;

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

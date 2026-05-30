import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsArray,
  MaxLength,
  MinLength,
  Min,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PrescriptionStatus } from '@prisma/client';

export class PrescriptionImageDto {
  @ApiProperty({ example: 'https://storage.example.com/rx/image1.jpg' })
  @IsString()
  url!: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  sortOrder?: number;
}

export class CreatePrescriptionDto {
  @ApiProperty()
  @IsString()
  vendorId!: string;

  @ApiProperty({ example: 'Ahmed Mohamed' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  patientName!: string;

  @ApiPropertyOptional({ example: 'Dr. Youssef Ali' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  doctorName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiProperty({ type: [PrescriptionImageDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionImageDto)
  images!: PrescriptionImageDto[];
}

export class ResubmitPrescriptionDto {
  @ApiPropertyOptional({ type: [PrescriptionImageDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionImageDto)
  images?: PrescriptionImageDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class RejectPrescriptionDto {
  @ApiProperty({ example: 'Prescription image is blurry and unreadable' })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason!: string;
}

export class PrescriptionListQueryDto {
  @ApiPropertyOptional({ enum: PrescriptionStatus })
  @IsOptional()
  @IsEnum(PrescriptionStatus)
  status?: PrescriptionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendorId?: string;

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

export class PrescriptionImageResponseDto {
  id!: string;
  url!: string;
  sortOrder!: number;
}

export class PrescriptionResponseDto {
  id!: string;
  tenantId!: string;
  customerId!: string;
  vendorId!: string;
  status!: string;
  doctorName!: string | null;
  patientName!: string;
  notes!: string | null;
  rejectionReason!: string | null;
  rejectionCount!: number;
  verifiedAt!: string | null;
  verifiedBy!: string | null;
  images!: PrescriptionImageResponseDto[];
  createdAt!: string;
  updatedAt!: string;
  customer?: { fullName: string | null; phone: string | null };
  vendor?: { nameEn: string; nameAr: string };
}

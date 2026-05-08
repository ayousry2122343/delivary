import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsEnum, IsDateString } from 'class-validator';
import { DriverDocumentType, DocumentStatus } from '@prisma/client';

export class UploadDocumentDto {
  @ApiProperty({ enum: DriverDocumentType })
  @IsEnum(DriverDocumentType)
  type!: DriverDocumentType;

  @ApiProperty({ example: 'https://minio.local/docs/license.pdf' })
  @IsString()
  fileUrl!: string;

  @ApiPropertyOptional({ description: 'ISO date when document expires' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class ReviewDocumentDto {
  @ApiProperty({ enum: [DocumentStatus.APPROVED, DocumentStatus.REJECTED] })
  @IsEnum(DocumentStatus)
  status!: DocumentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reviewNote?: string;
}

export class DocumentResponseDto {
  id!: string;
  driverId!: string;
  type!: string;
  fileUrl!: string;
  status!: string;
  reviewedBy!: string | null;
  reviewNote!: string | null;
  expiresAt!: string | null;
  createdAt!: string;
  updatedAt!: string;
}

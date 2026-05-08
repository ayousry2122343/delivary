import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateEmailTemplateDto {
  @ApiProperty({ minLength: 3, maxLength: 100 })
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name!: string;

  @ApiProperty()
  @IsString()
  subjectEn!: string;

  @ApiProperty()
  @IsString()
  subjectAr!: string;

  @ApiProperty()
  @IsString()
  bodyHtmlEn!: string;

  @ApiProperty()
  @IsString()
  bodyHtmlAr!: string;

  @ApiPropertyOptional({ type: [String], default: [] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variables?: string[];
}

export class UpdateEmailTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subjectEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subjectAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bodyHtmlEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bodyHtmlAr?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variables?: string[];
}

export class PreviewEmailTemplateDto {
  @ApiProperty()
  @IsObject()
  variables!: Record<string, string>;
}

export class EmailTemplateListQueryDto {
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

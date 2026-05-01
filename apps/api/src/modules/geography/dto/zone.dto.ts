import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ZoneStatus } from '@prisma/client';

export class GeoJsonPolygonDto {
  @ApiProperty({ example: 'Polygon' })
  @IsString()
  @IsIn(['Polygon'])
  type!: 'Polygon';

  @ApiProperty({
    description:
      'Array of linear rings. First ring is exterior, rest are holes. Each ring is an array of [lng, lat] pairs. First and last must be equal.',
    example: [
      [
        [31.2, 30.0],
        [31.4, 30.0],
        [31.4, 30.2],
        [31.2, 30.2],
        [31.2, 30.0],
      ],
    ],
  })
  @IsArray()
  coordinates!: number[][][];
}

export class CreateZoneDto {
  @ApiProperty()
  @IsString()
  cityId!: string;

  @ApiProperty({ example: 'CAI-CENTER' })
  @IsString()
  code!: string;

  @ApiProperty({ example: 'Cairo Center' })
  @IsString()
  nameEn!: string;

  @ApiProperty({ example: 'وسط القاهرة' })
  @IsString()
  nameAr!: string;

  @ApiPropertyOptional({ enum: ZoneStatus })
  @IsOptional()
  @IsEnum(ZoneStatus)
  status?: ZoneStatus;

  @ApiProperty({ example: 25 })
  @IsNumber()
  @Min(0)
  baseDeliveryFee!: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderValue?: number;

  @ApiPropertyOptional({ example: 1.5 })
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  surgeMultiplier?: number;

  @ApiProperty({ type: GeoJsonPolygonDto })
  @ValidateNested()
  @Type(() => GeoJsonPolygonDto)
  polygon!: GeoJsonPolygonDto;
}

export class UpdateZoneDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional({ enum: ZoneStatus })
  @IsOptional()
  @IsEnum(ZoneStatus)
  status?: ZoneStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  baseDeliveryFee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  surgeMultiplier?: number;

  @ApiPropertyOptional({ type: GeoJsonPolygonDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GeoJsonPolygonDto)
  polygon?: GeoJsonPolygonDto;
}

export class ZoneResponseDto {
  id!: string;
  cityId!: string;
  cityCode!: string;
  countryCode!: string;
  code!: string;
  nameEn!: string;
  nameAr!: string;
  status!: ZoneStatus;
  baseDeliveryFee!: number;
  minOrderValue!: number;
  surgeMultiplier!: number;
  polygon!: GeoJsonPolygonDto;
  createdAt!: string;
}

import { ApiProperty } from '@nestjs/swagger';
import { IsLatitude, IsLongitude } from 'class-validator';
import { Type } from 'class-transformer';

export class ZoneCheckQuery {
  @ApiProperty({ example: 30.0444 })
  @Type(() => Number)
  @IsLatitude()
  lat!: number;

  @ApiProperty({ example: 31.2357 })
  @Type(() => Number)
  @IsLongitude()
  lng!: number;
}

export class ZoneCheckZoneSummary {
  id!: string;
  code!: string;
  nameEn!: string;
  nameAr!: string;
  cityCode!: string;
  countryCode!: string;
  baseDeliveryFee!: number;
  minOrderValue!: number;
  surgeMultiplier!: number;
}

export class ZoneCheckResponseDto {
  @ApiProperty()
  inZone!: boolean;

  @ApiProperty({ type: ZoneCheckZoneSummary, nullable: true })
  zone!: ZoneCheckZoneSummary | null;
}

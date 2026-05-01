import { ApiProperty } from '@nestjs/swagger';

export class CityResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'CAI' })
  code!: string;

  @ApiProperty({ example: 'Cairo' })
  nameEn!: string;

  @ApiProperty({ example: 'القاهرة' })
  nameAr!: string;

  @ApiProperty({ example: 'EG' })
  countryCode!: string;

  @ApiProperty({ example: 30.0444 })
  centerLat!: number;

  @ApiProperty({ example: 31.2357 })
  centerLng!: number;

  @ApiProperty({ example: true })
  isActive!: boolean;
}

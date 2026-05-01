import { ApiProperty } from '@nestjs/swagger';

export class CountryResponseDto {
  @ApiProperty({ example: 'cmaaaaaa00000bbbbbbbb' })
  id!: string;

  @ApiProperty({ example: 'EG', description: 'ISO 3166-1 alpha-2' })
  code!: string;

  @ApiProperty({ example: 'Egypt' })
  nameEn!: string;

  @ApiProperty({ example: 'مصر' })
  nameAr!: string;

  @ApiProperty({ example: 'EGP' })
  currency!: string;

  @ApiProperty({ example: 14 })
  vatPercent!: number;

  @ApiProperty({ example: '+20' })
  phonePrefix!: string;

  @ApiProperty({ example: true })
  isActive!: boolean;
}

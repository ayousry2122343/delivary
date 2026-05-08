import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, ValidateIf } from 'class-validator';

export class CreateFavoriteDto {
  @ApiPropertyOptional({ description: 'Vendor ID to favorite' })
  @ValidateIf((o) => !o.productId)
  @IsString()
  vendorId?: string;

  @ApiPropertyOptional({ description: 'Product ID to favorite' })
  @ValidateIf((o) => !o.vendorId)
  @IsString()
  productId?: string;
}

export class FavoriteResponseDto {
  id!: string;
  tenantId!: string;
  userId!: string;
  vendorId!: string | null;
  productId!: string | null;
  createdAt!: string;
}

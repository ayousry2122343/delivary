import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsNumber,
  IsArray,
  IsDateString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

// ─── Modifier sub-DTO ───

export class ModifierSelectionDto {
  @ApiProperty({ example: 'clx_modifier_id' })
  @IsString()
  modifierId!: string;
}

// ─── Input DTOs ───

export class AddToCartDto {
  @ApiProperty({ example: 'clx_vendor_id' })
  @IsString()
  vendorId!: string;

  @ApiProperty({ example: 'clx_product_id' })
  @IsString()
  productId!: string;

  @ApiPropertyOptional({ example: 'clx_variant_id' })
  @IsOptional()
  @IsString()
  variantId?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  specialNotes?: string;

  @ApiPropertyOptional({ type: [ModifierSelectionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ModifierSelectionDto)
  modifiers?: ModifierSelectionDto[];
}

export class UpdateCartItemDto {
  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  specialNotes?: string;
}

export class UpdateCartDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  specialNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branchId?: string;
}

// ─── Response DTOs ───

export class CartItemResponseDto {
  id!: string;
  productId!: string;
  productNameEn!: string;
  productNameAr!: string;
  variantId!: string | null;
  quantity!: number;
  unitPrice!: number;
  totalPrice!: number;
  specialNotes!: string | null;
  modifiers!: unknown[];
}

export class CartResponseDto {
  id!: string;
  vendorId!: string;
  vendorNameEn!: string;
  vendorNameAr!: string;
  specialNotes!: string | null;
  scheduledAt!: string | null;
  items!: CartItemResponseDto[];
  subtotal!: number;
}

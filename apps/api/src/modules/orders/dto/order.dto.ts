import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsDateString,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { OrderStatus, PaymentMethod } from '@prisma/client';

export class CreateOrderDto {
  @ApiProperty({ description: 'Cart ID to create order from' })
  @IsString()
  cartId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  addressId?: string;

  @ApiPropertyOptional({ enum: PaymentMethod, default: PaymentMethod.COD })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  specialNotes?: string;

  @ApiPropertyOptional({ description: 'ISO date string for scheduled delivery' })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiPropertyOptional({ description: 'Prescription ID for pharmacy orders' })
  @IsOptional()
  @IsString()
  prescriptionId?: string;

  @ApiPropertyOptional({ description: 'Request express delivery', default: false })
  @IsOptional()
  @IsBoolean()
  isExpress?: boolean;
}

export class UpdateOrderStatusDto {
  @ApiProperty({ enum: OrderStatus })
  @IsEnum(OrderStatus)
  status!: OrderStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class OrderListQueryDto {
  @ApiPropertyOptional({ enum: OrderStatus })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendorId?: string;

  @ApiPropertyOptional({ description: 'Search by order number or customer name' })
  @IsOptional()
  @IsString()
  search?: string;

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

export class OrderItemResponseDto {
  id!: string;
  orderId!: string;
  productId!: string;
  variantId!: string | null;
  nameEn!: string;
  nameAr!: string;
  quantity!: number;
  unitPrice!: number;
  totalPrice!: number;
  specialNotes!: string | null;
  modifiersJson!: unknown;
  createdAt!: string;
}

export class OrderStatusHistoryResponseDto {
  id!: string;
  orderId!: string;
  fromStatus!: string | null;
  toStatus!: string;
  changedBy!: string | null;
  note!: string | null;
  createdAt!: string;
}

export class OrderCustomerSummaryDto {
  fullName!: string | null;
  phone!: string | null;
}

export class OrderVendorSummaryDto {
  nameEn!: string;
  nameAr!: string;
}

export class OrderDriverSummaryDto {
  fullName!: string | null;
}

export class OrderResponseDto {
  id!: string;
  tenantId!: string;
  orderNumber!: string;
  userId!: string;
  vendorId!: string;
  branchId!: string | null;
  addressId!: string | null;
  status!: string;
  paymentMethod!: string;
  subtotal!: number;
  deliveryFee!: number;
  discount!: number;
  tax!: number;
  total!: number;
  currency!: string;
  specialNotes!: string | null;
  scheduledAt!: string | null;
  acceptedAt!: string | null;
  preparedAt!: string | null;
  pickedUpAt!: string | null;
  deliveredAt!: string | null;
  cancelledAt!: string | null;
  cancelReason!: string | null;
  cancelledBy!: string | null;
  estimatedPrepMins!: number | null;
  estimatedDeliveryMins!: number | null;
  isExpress!: boolean;
  createdAt!: string;
  updatedAt!: string;
  items!: OrderItemResponseDto[];
  statusHistory!: OrderStatusHistoryResponseDto[];
  customer?: OrderCustomerSummaryDto;
  vendor?: OrderVendorSummaryDto;
  driver?: OrderDriverSummaryDto;
}

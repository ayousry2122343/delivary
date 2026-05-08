import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentGateway, PaymentStatus } from '@prisma/client';

export class InitiatePaymentDto {
  @ApiProperty({ description: 'Order ID to pay for' })
  @IsString()
  orderId!: string;

  @ApiPropertyOptional({ enum: PaymentGateway })
  @IsOptional()
  @IsEnum(PaymentGateway)
  gateway?: PaymentGateway;
}

export class RefundPaymentDto {
  @ApiPropertyOptional({ description: 'Partial refund amount (omit for full refund)' })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0.01)
  amount?: number;
}

export class PaymentListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  orderId?: string;

  @ApiPropertyOptional({ enum: PaymentStatus })
  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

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

export class PaymentResponseDto {
  id!: string;
  tenantId!: string;
  orderId!: string;
  userId!: string;
  gateway!: string;
  method!: string;
  status!: string;
  amount!: number;
  currency!: string;
  gatewayRef!: string | null;
  gatewayResponse!: unknown;
  refundedAmount!: number;
  failureReason!: string | null;
  paidAt!: string | null;
  refundedAt!: string | null;
  createdAt!: string;
  updatedAt!: string;
}

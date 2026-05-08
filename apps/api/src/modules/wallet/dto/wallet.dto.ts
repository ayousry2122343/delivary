import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  WalletType,
  WalletTransactionType,
  WalletTransactionReason,
} from '@prisma/client';

export class CreateWalletDto {
  @ApiProperty({ enum: WalletType })
  @IsEnum(WalletType)
  type!: WalletType;

  @ApiPropertyOptional({ default: 'EGP' })
  @IsOptional()
  @IsString()
  currency?: string;
}

export class TopUpDto {
  @ApiProperty({ example: 100, minimum: 0.01 })
  @IsNumber()
  @Type(() => Number)
  @Min(0.01)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class CreditDto {
  @ApiProperty({ description: 'Wallet ID to credit' })
  @IsString()
  walletId!: string;

  @ApiProperty({ example: 50, minimum: 0.01 })
  @IsNumber()
  @Type(() => Number)
  @Min(0.01)
  amount!: number;

  @ApiProperty({ enum: WalletTransactionReason })
  @IsEnum(WalletTransactionReason)
  reason!: WalletTransactionReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class DebitDto {
  @ApiProperty({ description: 'Wallet ID to debit' })
  @IsString()
  walletId!: string;

  @ApiProperty({ example: 50, minimum: 0.01 })
  @IsNumber()
  @Type(() => Number)
  @Min(0.01)
  amount!: number;

  @ApiProperty({ enum: WalletTransactionReason })
  @IsEnum(WalletTransactionReason)
  reason!: WalletTransactionReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class TransactionListQueryDto {
  @ApiPropertyOptional({ enum: WalletTransactionType })
  @IsOptional()
  @IsEnum(WalletTransactionType)
  type?: WalletTransactionType;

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

export class WalletResponseDto {
  id!: string;
  tenantId!: string;
  userId!: string;
  type!: string;
  balance!: number;
  currency!: string;
  isActive!: boolean;
  createdAt!: string;
  updatedAt!: string;
}

export class WalletTransactionResponseDto {
  id!: string;
  walletId!: string;
  type!: string;
  reason!: string;
  amount!: number;
  balanceBefore!: number;
  balanceAfter!: number;
  referenceId!: string | null;
  referenceType!: string | null;
  note!: string | null;
  createdAt!: string;
}

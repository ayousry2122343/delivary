import { IsString, IsNumber, IsOptional } from 'class-validator';

export class CreateCardIntentionDto {
  @IsString()
  orderId: string;

  @IsNumber()
  amount: number;

  @IsString()
  currency: string;
}

export class CreateFawryIntentionDto {
  @IsString()
  orderId: string;

  @IsNumber()
  amount: number;
}

export class CreateWalletIntentionDto {
  @IsString()
  orderId: string;

  @IsNumber()
  amount: number;

  @IsString()
  walletPhone: string;
}

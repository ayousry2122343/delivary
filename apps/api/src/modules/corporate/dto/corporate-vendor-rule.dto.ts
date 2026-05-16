import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsEnum } from 'class-validator';
import { VendorRuleType } from '@prisma/client';

export class CreateVendorRuleDto {
  @ApiProperty()
  @IsString()
  vendorId!: string;

  @ApiProperty({ enum: VendorRuleType })
  @IsEnum(VendorRuleType)
  ruleType!: VendorRuleType;
}

import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { OtpPurpose } from '@prisma/client';

export class SendOtpDto {
  @ApiProperty({ example: '+201234567890' })
  @IsString()
  phone!: string;

  @ApiProperty({ enum: OtpPurpose, default: OtpPurpose.LOGIN, required: false })
  @IsOptional()
  @IsEnum(OtpPurpose)
  purpose?: OtpPurpose = OtpPurpose.LOGIN;

  @ApiProperty({ example: 'EG', required: false })
  @IsOptional()
  @IsString()
  countryCode?: string;
}

export class SendOtpResponseDto {
  challengeId!: string;
  expiresAt!: string;
}

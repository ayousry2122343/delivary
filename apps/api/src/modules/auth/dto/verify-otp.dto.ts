import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class VerifyOtpDto {
  @ApiProperty({ example: 'cln1abc...' })
  @IsString()
  challengeId!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  code!: string;
}

export class TokenUserDto {
  id!: string;
  phone!: string | null;
  role!: string;
  status!: string;
  locale!: string;
}

export class TokenResponseDto {
  accessToken!: string;
  refreshToken!: string;
  expiresIn!: number; // seconds
  user!: TokenUserDto;
}

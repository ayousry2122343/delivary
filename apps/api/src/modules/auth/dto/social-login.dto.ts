import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';

export type SocialProvider = 'google' | 'apple' | 'facebook';

export class SocialLoginDto {
  @ApiProperty({ enum: ['google', 'apple', 'facebook'], example: 'google' })
  @IsString()
  @IsIn(['google', 'apple', 'facebook'])
  provider!: SocialProvider;

  @ApiProperty({ example: 'eyJhbGciOiJSUzI1NiI...' })
  @IsString()
  idToken!: string;
}

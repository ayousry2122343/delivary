import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class BilingualText {
  @ApiProperty({ example: 'مرحبا' })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  ar!: string;

  @ApiProperty({ example: 'Hello' })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  en!: string;
}

export function pickLocale(text: BilingualText, locale: 'ar' | 'en'): string {
  return text[locale] ?? text.en ?? text.ar;
}

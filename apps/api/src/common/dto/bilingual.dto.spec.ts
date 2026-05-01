import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BilingualText, pickLocale } from './bilingual.dto';

describe('BilingualText', () => {
  it('validates a complete payload', async () => {
    const dto = plainToInstance(BilingualText, { ar: 'مرحبا', en: 'Hello' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects empty strings', async () => {
    const dto = plainToInstance(BilingualText, { ar: '', en: '' });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects strings longer than 255 chars', async () => {
    const dto = plainToInstance(BilingualText, {
      ar: 'a'.repeat(256),
      en: 'a'.repeat(256),
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe('pickLocale', () => {
  it('returns the requested locale', () => {
    const text: BilingualText = Object.assign(new BilingualText(), { ar: 'مرحبا', en: 'Hello' });
    expect(pickLocale(text, 'ar')).toBe('مرحبا');
    expect(pickLocale(text, 'en')).toBe('Hello');
  });

  it('falls back to en when ar is missing', () => {
    const text = Object.assign(new BilingualText(), { ar: '', en: 'Hello' }) as BilingualText;
    text.ar = undefined as unknown as string;
    expect(pickLocale(text, 'ar')).toBe('Hello');
  });

  it('falls back to ar when en is missing', () => {
    const text = Object.assign(new BilingualText(), { ar: 'مرحبا' }) as BilingualText;
    text.en = undefined as unknown as string;
    expect(pickLocale(text, 'en')).toBe('مرحبا');
  });
});

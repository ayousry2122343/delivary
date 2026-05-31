import { describe, it, expect } from 'vitest';
import { formatNumber, formatPrice } from '../src/format';

describe('formatNumber', () => {
  it('groups thousands with Latin numerals by default', () => {
    expect(formatNumber(1247)).toBe('1,247');
    expect(formatNumber(482350)).toBe('482,350');
  });

  it('keeps decimals', () => {
    expect(formatNumber(4.8)).toBe('4.8');
  });

  it('converts to Arabic-Indic numerals with Arabic separators when requested', () => {
    expect(formatNumber(1247, { numerals: 'arabic' })).toBe('١٬٢٤٧');
    expect(formatNumber(4.8, { numerals: 'arabic' })).toBe('٤٫٨');
  });
});

describe('formatPrice', () => {
  it('appends the localized currency label (Latin numerals = Egypt/Gulf standard)', () => {
    expect(formatPrice(185, { locale: 'en' })).toBe('185 EGP');
    expect(formatPrice(185, { locale: 'ar' })).toBe('185 ج.م');
  });

  it('supports fixed decimals', () => {
    expect(formatPrice(85.5, { locale: 'en', decimals: 2 })).toBe('85.50 EGP');
  });

  it('supports Arabic-Indic numerals when explicitly requested', () => {
    expect(formatPrice(185, { locale: 'ar', numerals: 'arabic' })).toBe('١٨٥ ج.م');
  });
});

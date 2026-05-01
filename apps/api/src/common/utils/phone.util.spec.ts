import { describe, it, expect } from 'vitest';
import { normalizePhone, InvalidPhoneError } from './phone.util';

describe('normalizePhone', () => {
  it('preserves valid E.164 input', () => {
    expect(normalizePhone('+201234567890')).toBe('+201234567890');
  });

  it('strips spaces, dashes, and parentheses', () => {
    expect(normalizePhone('+20 (123) 456-7890')).toBe('+201234567890');
  });

  it('converts 00 prefix to +', () => {
    expect(normalizePhone('00201234567890')).toBe('+201234567890');
  });

  it('uses EG country fallback for leading 0', () => {
    expect(normalizePhone('01234567890', 'EG')).toBe('+201234567890');
  });

  it('uses EG country fallback for raw local number', () => {
    expect(normalizePhone('1234567890', 'EG')).toBe('+201234567890');
  });

  it('uses SA country fallback', () => {
    expect(normalizePhone('0512345678', 'SA')).toBe('+966512345678');
  });

  it('uses AE country fallback', () => {
    expect(normalizePhone('0501234567', 'AE')).toBe('+971501234567');
  });

  it('throws InvalidPhoneError for garbage', () => {
    expect(() => normalizePhone('abcdef')).toThrow(InvalidPhoneError);
  });

  it('throws when no country code and no + prefix', () => {
    expect(() => normalizePhone('1234567890')).toThrow(InvalidPhoneError);
  });

  it('throws for + prefix that is too short', () => {
    expect(() => normalizePhone('+123')).toThrow(InvalidPhoneError);
  });
});

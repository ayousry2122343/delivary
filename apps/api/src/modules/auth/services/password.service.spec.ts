import { describe, it, expect, beforeAll } from 'vitest';
import { PasswordService } from './password.service';

describe('PasswordService', () => {
  let service: PasswordService;

  beforeAll(() => {
    service = new PasswordService();
  });

  it('hash returns a non-equal bcrypt hash', async () => {
    const plain = 'Pass1234';
    const hash = await service.hash(plain);
    expect(hash).not.toBe(plain);
    expect(hash).toMatch(/^\$2[aby]\$/);
  });

  it('compare returns true for a matching plain/hash pair', async () => {
    const plain = 'Pass1234';
    const hash = await service.hash(plain);
    expect(await service.compare(plain, hash)).toBe(true);
  });

  it('compare returns false for a mismatching pair', async () => {
    const hash = await service.hash('Pass1234');
    expect(await service.compare('Wrong1234', hash)).toBe(false);
  });

  it('validateStrength rejects passwords shorter than 8 chars', () => {
    const r = service.validateStrength('short');
    expect(r.valid).toBe(false);
    expect(r.reason).toMatch(/at least 8/i);
  });

  it('validateStrength rejects passwords without a digit', () => {
    const r = service.validateStrength('alllowercase');
    expect(r.valid).toBe(false);
    expect(r.reason).toMatch(/digit/i);
  });

  it('validateStrength rejects passwords without a letter', () => {
    const r = service.validateStrength('12345678');
    expect(r.valid).toBe(false);
    expect(r.reason).toMatch(/letter/i);
  });

  it('validateStrength accepts a strong password', () => {
    const r = service.validateStrength('Pass1234');
    expect(r.valid).toBe(true);
    expect(r.reason).toBeUndefined();
  });
});

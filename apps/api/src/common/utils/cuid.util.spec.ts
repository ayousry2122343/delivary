import { describe, it, expect } from 'vitest';
import { generateId, isValidId } from './cuid.util';

describe('cuid.util', () => {
  it('generateId returns a valid cuid2 string', () => {
    const id = generateId();
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
    expect(isValidId(id)).toBe(true);
  });

  it('generates unique ids on subsequent calls', () => {
    const a = generateId();
    const b = generateId();
    expect(a).not.toBe(b);
  });

  it('isValidId rejects garbage strings', () => {
    expect(isValidId('not-a-cuid')).toBe(false);
    expect(isValidId('')).toBe(false);
    expect(isValidId('123 with spaces')).toBe(false);
  });
});

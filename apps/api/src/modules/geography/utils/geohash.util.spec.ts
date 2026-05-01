import { describe, it, expect } from 'vitest';
import { geohashEncode } from './geohash.util';

describe('geohashEncode', () => {
  it('encodes (0, 0, 5) to "s0000"', () => {
    expect(geohashEncode(0, 0, 5)).toBe('s0000');
  });

  it('returns a 7-char string for default precision', () => {
    const hash = geohashEncode(30.0444, 31.2357);
    expect(hash).toHaveLength(7);
    expect(typeof hash).toBe('string');
  });

  it('Cairo coordinates produce a stable, characteristic prefix', () => {
    // Egypt sits in the "stq" geohash area; Cairo should start with "stq"
    const hash = geohashEncode(30.0444, 31.2357);
    expect(hash.startsWith('stq')).toBe(true);
  });

  it('two close points share a prefix', () => {
    const a = geohashEncode(30.0444, 31.2357, 7);
    const b = geohashEncode(30.0445, 31.2358, 7);
    // Sub-100m apart: they should share at least a 5-char prefix.
    expect(a.slice(0, 5)).toBe(b.slice(0, 5));
  });

  it('two far-apart points do not share a prefix', () => {
    const a = geohashEncode(30.0, 31.0, 7); // Cairo area
    const b = geohashEncode(-33.0, 151.0, 7); // Sydney area
    expect(a[0]).not.toBe(b[0]);
  });

  it('throws on invalid latitude', () => {
    expect(() => geohashEncode(91, 0)).toThrow('Invalid latitude');
    expect(() => geohashEncode(-91, 0)).toThrow('Invalid latitude');
  });

  it('throws on invalid longitude', () => {
    expect(() => geohashEncode(0, 181)).toThrow('Invalid longitude');
    expect(() => geohashEncode(0, -181)).toThrow('Invalid longitude');
  });

  it('honors precision parameter', () => {
    expect(geohashEncode(30, 31, 3)).toHaveLength(3);
    expect(geohashEncode(30, 31, 9)).toHaveLength(9);
  });
});

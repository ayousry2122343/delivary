import { describe, it, expect } from 'vitest';
import { throttleConfig } from './throttle.config';

describe('throttleConfig', () => {
  it('defines three named throttlers (auth, mutation, read)', () => {
    expect(Array.isArray(throttleConfig.throttlers)).toBe(true);
    expect(throttleConfig.throttlers).toHaveLength(3);
    const names = throttleConfig.throttlers.map((t) => t.name);
    expect(names).toEqual(['auth', 'mutation', 'read']);
  });

  it('configures auth throttler at 5 req / 60s', () => {
    const auth = throttleConfig.throttlers.find((t) => t.name === 'auth');
    expect(auth).toBeDefined();
    expect(auth!.ttl).toBe(60_000);
    expect(auth!.limit).toBe(5);
  });

  it('configures mutation throttler at 60 req / 60s', () => {
    const mutation = throttleConfig.throttlers.find((t) => t.name === 'mutation');
    expect(mutation).toBeDefined();
    expect(mutation!.ttl).toBe(60_000);
    expect(mutation!.limit).toBe(60);
  });

  it('configures read throttler at 300 req / 60s', () => {
    const read = throttleConfig.throttlers.find((t) => t.name === 'read');
    expect(read).toBeDefined();
    expect(read!.ttl).toBe(60_000);
    expect(read!.limit).toBe(300);
  });
});

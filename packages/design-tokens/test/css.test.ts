import { describe, it, expect } from 'vitest';
import { buildTailwindTheme } from '../src/css';

describe('buildTailwindTheme (Tailwind v4 @theme generation)', () => {
  const css = buildTailwindTheme();

  it('emits a Tailwind v4 @theme block', () => {
    expect(css).toContain('@theme');
  });

  it('maps the real brand orange ramp', () => {
    expect(css).toContain('--color-brand-500: #FF5E1F');
    expect(css).toContain('--color-brand-600: #F04205');
  });

  it('never emits the wrong Tailwind-default orange (#f97316 regression guard)', () => {
    expect(css.toLowerCase()).not.toContain('#f97316');
  });

  it('exposes the accent tokens', () => {
    expect(css).toContain('--color-saffron: #F2A900');
    expect(css).toContain('--color-noor-gold: #E8B23A');
    expect(css).toContain('--color-teal: #0F6E63');
  });

  it('exposes semantic status tokens', () => {
    expect(css).toContain('--color-success: #2A7F4B');
  });

  it('exposes Saffron customer surface tokens (light)', () => {
    expect(css).toContain('--color-canvas: #FBF7F2');
    expect(css).toContain('--color-surface: #FFFFFF');
    expect(css).toContain('--color-ink: #1A1410');
    expect(css).toContain('--color-line: #EFE6DC');
  });

  it('registers the brand font families', () => {
    expect(css).toContain('--font-display');
    expect(css).toContain('Cairo');
    expect(css).toContain('IBM Plex Sans Arabic');
  });
});

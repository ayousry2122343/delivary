import { describe, it, expect } from 'vitest';
import { colors } from '../src/colors';

describe('brand palette (single source of truth)', () => {
  it('keeps the real brand orange as primary-500 (not Tailwind default #f97316)', () => {
    expect(colors.primary[500]).toBe('#FF5E1F');
    expect(colors.primary[600]).toBe('#F04205');
  });

  it('defines the Saffron Table accent (ratings / deals)', () => {
    expect(colors.saffron).toBe('#F2A900');
  });

  it('defines the Souq Noor gold (tracking / rewards)', () => {
    expect(colors.noorGold).toBe('#E8B23A');
  });

  it('defines the teal trust / secondary brand color', () => {
    expect(colors.teal).toBe('#0F6E63');
  });

  it('keeps semantic status colors consistent across the platform', () => {
    expect(colors.success).toBe('#2A7F4B');
    expect(colors.warning).toBe('#F59E0B');
    expect(colors.danger).toBe('#DC2626');
  });
});

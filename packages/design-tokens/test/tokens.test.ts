import { describe, it, expect } from 'vitest';
import { colors, customerSurfaces, adminSurfaces } from '../src/colors';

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

describe('semantic surfaces (per layer)', () => {
  it('defines Saffron Table (customer) light + dark surfaces', () => {
    expect(customerSurfaces.light.canvas).toBe('#FBF7F2');
    expect(customerSurfaces.dark.canvas).toBe('#14110F');
  });

  it('defines Cairo Carbon (admin/vendor) light + dark surfaces from the spec', () => {
    expect(adminSurfaces.light.canvas).toBe('#F7F8FA');
    expect(adminSurfaces.light.surface).toBe('#FFFFFF');
    expect(adminSurfaces.light.surfaceSunken).toBe('#EEF0F3');
    expect(adminSurfaces.light.ink).toBe('#10141A');
    expect(adminSurfaces.light.line).toBe('#E4E7EC');
    expect(adminSurfaces.dark.canvas).toBe('#0E1115');
    expect(adminSurfaces.dark.surface).toBe('#171B21');
    expect(adminSurfaces.dark.surface2).toBe('#21262E');
    expect(adminSurfaces.dark.ink).toBe('#EDF0F4');
  });

  it('uses brand-400 as the Carbon focus ring', () => {
    expect(adminSurfaces.focusRing).toBe('#FF7A3C');
    expect(adminSurfaces.focusRing).toBe(colors.primary[400]);
  });
});

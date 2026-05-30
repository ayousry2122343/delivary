/**
 * Default Delivary brand palette.
 * Tenants override these via tenant.branding config at runtime.
 */
export const colors = {
  primary: {
    50: '#FFF4ED',
    100: '#FFE6D5',
    200: '#FFC8AA',
    300: '#FFA174',
    400: '#FF7A3C',
    500: '#FF5E1F',
    600: '#F04205',
    700: '#C73206',
    800: '#9D290D',
    900: '#7E250F',
    950: '#5E1C0C',
  },
  accent: {
    50: '#EFF6FF',
    500: '#1E5A8C',
    700: '#1E4A8C',
  },
  /** Saffron Table accent — ratings, deals, rewards highlights (single ownable job). */
  saffron: '#F2A900',
  /** Souq Noor gold — the "Noor" tracking line, rewards, hero moments. */
  noorGold: '#E8B23A',
  /** Trust / secondary brand color (tracking route base, trust cues). */
  teal: '#0F6E63',
  success: '#2A7F4B',
  warning: '#F59E0B',
  danger: '#DC2626',
  neutral: {
    50: '#F9FAFB',
    100: '#F3F4F6',
    200: '#E5E7EB',
    300: '#D1D5DB',
    400: '#9CA3AF',
    500: '#6B7280',
    600: '#4B5563',
    700: '#374151',
    800: '#1F2937',
    900: '#111827',
  },
} as const;

export type ColorPalette = typeof colors;

/**
 * Saffron Table semantic surfaces (customer-web + mobile).
 * Light is the default @theme; dark is applied via `html.dark`.
 */
export const customerSurfaces = {
  light: {
    canvas: '#FBF7F2',
    surface: '#FFFFFF',
    surfaceSunken: '#F5ECE2',
    ink: '#1A1410',
    inkSoft: '#6E5F54',
    line: '#EFE6DC',
  },
  dark: {
    canvas: '#14110F',
    surface: '#1F1A17',
    surface2: '#2A2320',
    ink: '#FBF7F2',
    inkSoft: '#B8A99E',
    line: '#3A322D',
  },
} as const;

export type CustomerSurfaces = typeof customerSurfaces;

/**
 * Cairo Carbon semantic surfaces (admin-web + vendor-web).
 * Sleek monochrome operational shell; orange is the one action color.
 * Light is the default; dark is applied via the `.dark-mode` selector.
 */
export const adminSurfaces = {
  light: {
    canvas: '#F7F8FA',
    surface: '#FFFFFF',
    surfaceSunken: '#EEF0F3',
    ink: '#10141A',
    inkSoft: '#5A6573',
    line: '#E4E7EC',
  },
  dark: {
    canvas: '#0E1115',
    surface: '#171B21',
    surface2: '#21262E',
    ink: '#EDF0F4',
    inkSoft: '#9AA5B3',
    line: '#2A2F38',
  },
  /** Focus ring (both themes) — brand-400, so focus reads as "the one action". */
  focusRing: '#FF7A3C',
} as const;

export type AdminSurfaces = typeof adminSurfaces;

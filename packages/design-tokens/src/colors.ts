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
  },
  accent: {
    50: '#EFF6FF',
    500: '#1E5A8C',
    700: '#1E4A8C',
  },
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

import { colors, customerSurfaces } from './colors';
import { typography } from './typography';

/**
 * Generate the Tailwind v4 `@theme` block from the canonical design tokens.
 *
 * This is the single source of truth for the web apps' brand palette and fonts.
 * It emits both `--color-brand-*` (the new names) and `--color-primary-*`
 * (backward-compatible aliases so existing `primary-*` utilities keep working).
 */
export function buildTailwindTheme(): string {
  const lines: string[] = ['@theme {'];

  lines.push('  /* brand ramp — single source of truth (#FF5E1F) */');
  for (const [k, v] of Object.entries(colors.primary)) {
    lines.push(`  --color-brand-${k}: ${v};`);
  }
  lines.push('  /* backward-compatible aliases for existing primary-* utilities */');
  for (const [k, v] of Object.entries(colors.primary)) {
    lines.push(`  --color-primary-${k}: ${v};`);
  }

  lines.push('  /* accents */');
  lines.push(`  --color-saffron: ${colors.saffron};`);
  lines.push(`  --color-noor-gold: ${colors.noorGold};`);
  lines.push(`  --color-teal: ${colors.teal};`);
  lines.push(`  --color-accent: ${colors.accent[500]};`);

  lines.push('  /* semantic status */');
  lines.push(`  --color-success: ${colors.success};`);
  lines.push(`  --color-warning: ${colors.warning};`);
  lines.push(`  --color-danger: ${colors.danger};`);

  const s = customerSurfaces.light;
  lines.push('  /* customer surfaces — Saffron Table (light) */');
  lines.push(`  --color-canvas: ${s.canvas};`);
  lines.push(`  --color-surface: ${s.surface};`);
  lines.push(`  --color-surface-sunken: ${s.surfaceSunken};`);
  lines.push(`  --color-ink: ${s.ink};`);
  lines.push(`  --color-ink-soft: ${s.inkSoft};`);
  lines.push(`  --color-line: ${s.line};`);

  lines.push('  /* fonts */');
  lines.push(`  --font-sans: ${typography.fontFamily.sans};`);
  lines.push('  --font-display: "Cairo", "Plus Jakarta Sans", system-ui, sans-serif;');
  lines.push('  --font-num: "Plus Jakarta Sans", system-ui, sans-serif;');
  lines.push(`  --font-mono: ${typography.fontFamily.mono};`);

  lines.push('}');
  return lines.join('\n') + '\n';
}

/**
 * Dark-theme overrides for the customer surfaces. Applied when `html.dark`
 * (or `.theme-dark`) is present; Tailwind utilities read these CSS vars at
 * runtime, so the same `bg-canvas`/`text-ink` classes flip automatically.
 */
export function buildCustomerDarkCss(): string {
  const d = customerSurfaces.dark;
  return [
    'html.dark, .theme-dark {',
    `  --color-canvas: ${d.canvas};`,
    `  --color-surface: ${d.surface};`,
    `  --color-surface-sunken: ${d.surface2};`,
    `  --color-ink: ${d.ink};`,
    `  --color-ink-soft: ${d.inkSoft};`,
    `  --color-line: ${d.line};`,
    '}',
  ].join('\n') + '\n';
}

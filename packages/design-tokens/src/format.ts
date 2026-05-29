/**
 * Number & price formatting — the cross-app numerals policy.
 * Default is Latin (Western) numerals, the standard for Egypt/Gulf digital UIs,
 * with an opt-in Arabic-Indic mode.
 */
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

const CURRENCY: Record<string, { en: string; ar: string }> = {
  EGP: { en: 'EGP', ar: 'ج.م' },
  SAR: { en: 'SAR', ar: 'ر.س' },
  AED: { en: 'AED', ar: 'د.إ' },
};

export type Numerals = 'latin' | 'arabic';

function toArabic(s: string): string {
  return s
    .replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)])
    .replace(/,/g, '٬')
    .replace(/\./g, '٫');
}

export function formatNumber(
  value: number | string,
  opts: { numerals?: Numerals } = {},
): string {
  const str = typeof value === 'number' ? String(value) : value;
  const negative = str.startsWith('-');
  const abs = negative ? str.slice(1) : str;
  const [intPart, decPart] = abs.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  let latin = decPart != null ? `${grouped}.${decPart}` : grouped;
  if (negative) latin = '-' + latin;
  return opts.numerals === 'arabic' ? toArabic(latin) : latin;
}

export function formatPrice(
  amount: number,
  opts: {
    locale?: 'ar' | 'en';
    numerals?: Numerals;
    currency?: keyof typeof CURRENCY;
    decimals?: number;
  } = {},
): string {
  const { locale = 'en', numerals = 'latin', currency = 'EGP', decimals } = opts;
  const fixed = decimals != null ? amount.toFixed(decimals) : String(amount);
  const number = formatNumber(fixed, { numerals });
  const label = CURRENCY[currency][locale];
  return `${number} ${label}`;
}

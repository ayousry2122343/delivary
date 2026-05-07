import { createI18n } from 'vue-i18n';
import ar from './ar.json';
import en from './en.json';

export type MessageSchema = typeof ar;

const savedLocale = localStorage.getItem('delivary-locale') ?? 'ar';

export const i18n = createI18n<[MessageSchema], 'ar' | 'en'>({
  legacy: false,
  locale: savedLocale,
  fallbackLocale: 'en',
  messages: { ar, en },
});

export function setLocale(loc: 'ar' | 'en') {
  (i18n.global.locale as unknown as { value: string }).value = loc;
  localStorage.setItem('delivary-locale', loc);
  document.documentElement.lang = loc;
  document.documentElement.dir = loc === 'ar' ? 'rtl' : 'ltr';
}

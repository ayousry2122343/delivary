import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import en from '@/i18n/en.json';
import ar from '@/i18n/ar.json';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      ar: { translation: ar },
    },
    fallbackLng: 'en',
    supportedLngs: ['en', 'ar'],
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'delivary-lang',
    },
  });

function applyDir(lang: string) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

export function setLanguage(lang: 'en' | 'ar') {
  i18n.changeLanguage(lang);
  applyDir(lang);
}

i18n.on('languageChanged', applyDir);

// `languageChanged` fires *during* init() — before the handler above is
// attached — so the dir/lang for a cached non-English language was never
// applied on first load (Arabic content rendered inside an LTR document).
// Apply it once for the initially-detected language.
applyDir(i18n.language);

export default i18n;

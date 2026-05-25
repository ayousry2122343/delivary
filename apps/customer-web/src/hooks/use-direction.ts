import { useTranslation } from 'react-i18next';

export function useDirection() {
  const { i18n } = useTranslation();
  const isRtl = i18n.language === 'ar';
  return { isRtl, dir: isRtl ? 'rtl' : 'ltr' } as const;
}

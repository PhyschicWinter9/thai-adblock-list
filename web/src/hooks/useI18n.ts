import { useTranslation } from 'react-i18next'

export type Language = 'en' | 'th'

export function useI18n() {
  const { t, i18n } = useTranslation()
  return {
    t: (key: string): string => t(key),
    list: (key: string): string[] => t(key, { returnObjects: true }) as string[],
    language: i18n.language as Language,
    changeLanguage: (language: Language) => void i18n.changeLanguage(language),
  }
}

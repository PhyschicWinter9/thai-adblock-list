import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import th from './locales/th.json'

const STORAGE_KEY = 'thai-adblock-language'

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language
  document.title = i18n.t('meta.title')
})

const saved = localStorage.getItem(STORAGE_KEY)

void i18n
  .use(initReactI18next)
  .init({
    resources: { en: { translation: en }, th: { translation: th } },
    lng: saved === 'en' || saved === 'th' ? saved : navigator.language.startsWith('th') ? 'th' : 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  })
  // Only a choice made by the user is saved
  .then(() => i18n.on('languageChanged', (language) => localStorage.setItem(STORAGE_KEY, language)))

export default i18n

import { REPOSITORY } from '../data/links'
import { useI18n } from '../hooks/useI18n'

export default function Footer() {
  const { t, language } = useI18n()
  const readme = language === 'th' ? 'README-TH.md' : 'README.md'

  return (
    <footer className="container-page section flex flex-col gap-4 py-8 text-sm sm:py-8 md:flex-row md:items-center md:justify-between">
      <p className="max-w-xl leading-relaxed">{t('footer.about')}</p>
      <ul className="flex flex-wrap items-center gap-x-6">
        <li>{t('footer.madeBy')}</li>
        <li>
          <a href={`${REPOSITORY}/blob/main/${readme}`} className="link inline-flex min-h-11 min-w-11 items-center">
            {t('footer.documentation')}
          </a>
        </li>
        <li>
          <a href={`${REPOSITORY}/blob/main/LICENSE`} className="link inline-flex min-h-11 items-center">
            {t('footer.license')}
          </a>
        </li>
      </ul>
    </footer>
  )
}

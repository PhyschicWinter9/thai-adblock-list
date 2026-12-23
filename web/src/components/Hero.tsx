import { REPOSITORY } from '../data/links'
import { useI18n } from '../hooks/useI18n'
import BrowserDrawing from './BrowserDrawing'

export default function Hero() {
  const { t } = useI18n()

  return (
    <section
      id="top"
      className="container-page grid items-center gap-x-20 gap-y-12 py-12 sm:py-16 lg:grid-cols-2 short:py-8"
    >
      <div>
        <h1 className="text-4xl leading-[1.1] tracking-tight sm:text-5xl sm:leading-[1.1] xl:text-6xl xl:leading-[1.05]">
          {t('hero.title')}
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed">{t('hero.description')}</p>
        <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-2">
          <a href="#subscribe" className="button button-primary min-h-12 px-7 max-sm:w-full">
            {t('hero.cta')}
          </a>
          <a href={REPOSITORY} className="link inline-flex min-h-11 items-center max-sm:mx-auto">
            {t('hero.github')}
          </a>
        </div>
      </div>
      <BrowserDrawing />
    </section>
  )
}

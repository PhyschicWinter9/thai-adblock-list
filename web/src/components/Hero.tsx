import { SiGithub } from '@icons-pack/react-simple-icons'
import { Check } from 'lucide-react'
import { REPOSITORY } from '../data/links'
import { useI18n } from '../hooks/useI18n'

export default function Hero() {
  const { t, list } = useI18n()

  return (
    <section id="top" className="container-page grid gap-10 py-14 sm:py-20 lg:grid-cols-[3fr_2fr] lg:items-center lg:gap-16">
      <div>
        <h1 className="text-[2rem] tracking-tight sm:text-6xl">Thai Adblock List</h1>
        <p className="mt-4 text-xl font-medium text-gray-900 sm:text-2xl dark:text-white">{t('hero.subtitle')}</p>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-pretty">{t('hero.description')}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <a href="#subscribe" className="button button-primary">
            {t('hero.cta')}
          </a>
          <a href={REPOSITORY} className="button button-secondary">
            <SiGithub aria-hidden className="size-5" />
            {t('hero.github')}
          </a>
        </div>
      </div>
      <ul className="space-y-4 text-lg">
        {list('hero.points').map((point) => (
          <li key={point} className="flex gap-3">
            <Check aria-hidden className="mt-1 size-5 shrink-0 text-blue-600 dark:text-blue-400" />
            {point}
          </li>
        ))}
      </ul>
    </section>
  )
}

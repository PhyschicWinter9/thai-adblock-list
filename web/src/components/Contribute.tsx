import { ArrowUpRight } from 'lucide-react'
import { REPOSITORY } from '../data/links'
import { useI18n } from '../hooks/useI18n'

const WAYS = [
  { id: 'ad', href: `${REPOSITORY}/issues/new?title=Ad+not+blocked` },
  { id: 'broken', href: `${REPOSITORY}/issues/new?title=Website+broken` },
  { id: 'rule', href: `${REPOSITORY}/blob/main/adblock-filters-list/adblock-filters-list.txt` },
]

export default function Contribute() {
  const { t } = useI18n()

  return (
    <section id="contribute" className="section">
      <div className="container-page grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div>
          <h2 className="section-title">{t('contribute.title')}</h2>
          <p className="section-intro">{t('contribute.intro')}</p>
        </div>
        <ul className="divide-y divide-gray-200 border-y border-gray-200 dark:divide-gray-800 dark:border-gray-800">
          {WAYS.map(({ id, href }) => (
            <li key={id}>
              <a href={href} className="group flex items-center justify-between gap-4 py-4">
                <span>
                  <span className="block font-semibold text-gray-900 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-400">
                    {t(`contribute.${id}.title`)}
                  </span>
                  <span className="mt-1 block leading-relaxed">{t(`contribute.${id}.text`)}</span>
                </span>
                <ArrowUpRight aria-hidden className="size-5 shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

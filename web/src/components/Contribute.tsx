import { ArrowUpRight } from 'lucide-react'
import { REPOSITORY } from '../data/links'
import { useI18n } from '../hooks/useI18n'

const WAYS = [
  { id: 'ad', href: `${REPOSITORY}/issues/new?title=Ad+not+blocked&body=`, form: true },
  { id: 'broken', href: `${REPOSITORY}/issues/new?title=Website+broken&body=`, form: true },
  { id: 'rule', href: `${REPOSITORY}/blob/main/adblock-filters-list/adblock-filters-list.txt` },
]

export default function Contribute() {
  const { t } = useI18n()

  return (
    <section id="contribute" className="container-page section grid gap-8 lg:grid-cols-2 lg:gap-20">
      <div>
        <h2 className="section-title">{t('contribute.title')}</h2>
        <p className="section-intro">{t('contribute.intro')}</p>
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {WAYS.map(({ id, href, form }) => (
          <li key={id}>
            <a href={form ? href + encodeURIComponent(t(`contribute.${id}.form`)) : href} className="group flex items-center justify-between gap-4 py-4">
              <span>
                <span className="block font-semibold text-ink group-hover:text-accent">{t(`contribute.${id}.title`)}</span>
                <span className="mt-1 block leading-relaxed">{t(`contribute.${id}.text`)}</span>
              </span>
              <ArrowUpRight aria-hidden className="size-5 shrink-0 group-hover:text-accent" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

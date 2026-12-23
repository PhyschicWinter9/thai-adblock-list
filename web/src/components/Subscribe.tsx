import { FILTER_LISTS } from '../data/filterLists'
import { useI18n } from '../hooks/useI18n'
import ListCard from './ListCard'

export default function Subscribe() {
  const { t } = useI18n()

  return (
    <section id="subscribe" className="container-page section pt-10 sm:pt-10">
      <h2 className="section-title">{t('subscribe.title')}</h2>
      <p className="section-intro max-w-none">{t('subscribe.intro')}</p>
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {FILTER_LISTS.map((list) => (
          <ListCard key={list.id} list={list} />
        ))}
      </div>
    </section>
  )
}

import { FILTER_LISTS } from '../data/filterLists'
import { useI18n } from '../hooks/useI18n'
import ListCard from './ListCard'

export default function Subscribe() {
  const { t } = useI18n()

  return (
    <section id="subscribe" className="section bg-gray-50 dark:bg-gray-950">
      <div className="container-page">
        <h2 className="section-title">{t('subscribe.title')}</h2>
        <p className="section-intro">{t('subscribe.intro')}</p>
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {FILTER_LISTS.map((list) => (
            <ListCard key={list.id} list={list} />
          ))}
        </div>
        <p className="mt-6 max-w-3xl leading-relaxed">
          <strong className="text-gray-900 dark:text-white">{t('subscribe.helpTitle')}</strong> {t('subscribe.help')}{' '}
          <a href="#setup" className="link">
            {t('subscribe.helpLink')}
          </a>
        </p>
      </div>
    </section>
  )
}

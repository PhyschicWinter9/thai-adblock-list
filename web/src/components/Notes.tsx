import { useI18n } from '../hooks/useI18n'

const NOTES = ['also', 'trusted', 'abp', 'dns', 'tested', 'legacy']

export default function Notes() {
  const { t } = useI18n()

  return (
    <section id="notes" className="section bg-gray-50 dark:bg-gray-950">
      <div className="container-page">
        <h2 className="section-title">{t('notes.title')}</h2>
        <dl className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
          {NOTES.map((note) => (
            <div key={note}>
              <dt className="text-lg font-semibold text-gray-900 dark:text-white">{t(`notes.${note}.title`)}</dt>
              <dd className="mt-2 max-w-prose leading-relaxed">{t(`notes.${note}.text`)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

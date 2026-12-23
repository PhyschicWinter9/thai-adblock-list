import { useI18n } from '../hooks/useI18n'

/** Notes that prevent a wrong setup come first */
const NOTES = ['dns', 'legacy', 'tested', 'also']

export default function Notes() {
  const { t } = useI18n()

  return (
    <section id="notes" className="container-page section">
      <h2 className="section-title">{t('notes.title')}</h2>
      <dl className="mt-8 grid gap-x-20 gap-y-10 md:grid-cols-2">
        {NOTES.map((note) => (
          <div key={note}>
            <dt className="text-lg font-semibold text-ink">{t(`notes.${note}.title`)}</dt>
            <dd className="mt-1 max-w-prose leading-relaxed">{t(`notes.${note}.text`)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

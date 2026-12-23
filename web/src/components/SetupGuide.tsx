import { ChevronDown } from 'lucide-react'
import { useI18n } from '../hooks/useI18n'

const GROUPS = {
  extensions: ['ublock', 'abp', 'adguard', 'brave'],
  apps: ['computer', 'android', 'ios'],
}

export default function SetupGuide() {
  const { t, list } = useI18n()

  return (
    <section id="setup" className="section">
      <div className="container-page">
        <h2 className="section-title">{t('setup.title')}</h2>
        <p className="section-intro">{t('setup.intro')}</p>
        <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-2">
          {Object.entries(GROUPS).map(([group, guides]) => (
            <div key={group}>
              <h3 className="text-xl">{t(`setup.${group}`)}</h3>
              <p className="mt-2 leading-relaxed">{t(`setup.${group}Intro`)}</p>
              <div className="mt-4 divide-y divide-gray-200 border-y border-gray-200 dark:divide-gray-800 dark:border-gray-800">
                {guides.map((guide) => (
                  <details key={guide} className="group">
                    <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3 font-semibold text-gray-900 hover:text-blue-700 dark:text-white dark:hover:text-blue-400 [&::-webkit-details-marker]:hidden">
                      {t(`guides.${guide}.name`)}
                      <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
                    </summary>
                    <ol className="list-decimal space-y-2 pb-5 pl-6 leading-relaxed wrap-anywhere marker:font-semibold">
                      {list(`guides.${guide}.steps`).map((step) => (
                        <li key={step} className="pl-1">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

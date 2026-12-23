import { ChevronDown } from 'lucide-react'
import { FILTER_LISTS } from '../data/filterLists'
import { useI18n } from '../hooks/useI18n'
import CopyUrl from './CopyUrl'

const [UBLOCK, ABP, ADGUARD] = FILTER_LISTS
/** Every guide with the list it uses */
const GROUPS = {
  extensions: { ublock: UBLOCK, abp: ABP, adguard: ADGUARD, brave: UBLOCK },
  apps: { computer: ADGUARD, android: ADGUARD, ios: ADGUARD },
}

export default function SetupGuide() {
  const { t, list } = useI18n()

  return (
    <section id="setup" className="container-page section">
      <h2 className="section-title">{t('setup.title')}</h2>
      <p className="section-intro">{t('setup.intro')}</p>
      <div className="mt-8 grid gap-x-20 gap-y-12 lg:grid-cols-2">
        {Object.entries(GROUPS).map(([group, guides]) => (
          <div key={group} id={`setup-${group}`} className="scroll-mt-6 lg:row-span-2 lg:grid lg:grid-rows-subgrid lg:gap-y-4">
            <div>
              <h3 className="text-xl">{t(`setup.${group}`)}</h3>
              <p className="mt-1 leading-relaxed">{t(`setup.${group}Intro`)}</p>
            </div>
            <div className="divide-y divide-line self-start border-y border-line max-lg:mt-4">
              {Object.entries(guides).map(([guide, filterList]) => (
                // The shared name lets only one guide be open at a time
                <details key={guide} id={`guide-${guide}`} name="guide" className="group scroll-mt-4">
                  <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3 font-semibold text-ink hover:text-accent group-open:text-accent [&::-webkit-details-marker]:hidden">
                    {t(`guides.${guide}.name`)}
                    <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
                  </summary>
                  <div className="mb-3 flex flex-wrap gap-2">
                    <CopyUrl list={filterList} className="-ml-3" />
                  </div>
                  <ol className="list-decimal space-y-2 pb-5 pl-6 leading-relaxed wrap-anywhere marker:font-semibold marker:text-ink">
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
    </section>
  )
}

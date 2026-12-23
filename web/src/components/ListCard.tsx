import { SiAdblockplus, SiAdblockplusHex, SiAdguard, SiAdguardHex, SiUblockorigin, SiUblockoriginHex } from '@icons-pack/react-simple-icons'
import { ChevronDown } from 'lucide-react'
import { useEffect, useState } from 'react'
import { readList, subscribeLink, type FilterList, type ListInfo } from '../data/filterLists'
import { useI18n } from '../hooks/useI18n'
import CopyUrl, { UrlField } from './CopyUrl'

const LOGOS = {
  ublock: [SiUblockorigin, SiUblockoriginHex],
  abp: [SiAdblockplus, SiAdblockplusHex],
  adguard: [SiAdguard, SiAdguardHex],
} as const

export default function ListCard({ list }: { list: FilterList }) {
  const { t, language } = useI18n()
  const [info, setInfo] = useState<ListInfo | 'loading' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [pressed, setPressed] = useState(false)
  const [Logo, color] = LOGOS[list.id]
  const loaded = typeof info === 'object'

  useEffect(() => {
    let current = true
    fetch(list.url, { signal: AbortSignal.timeout(15_000) })
      .then((response) => (response.ok ? response.text() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then((text) => current && setInfo(readList(text)))
      .catch(() => current && setInfo('failed'))
    return () => {
      current = false
    }
  }, [list.url, attempt])

  return (
    <article className="rounded-xl border border-line bg-surface p-5 sm:p-7 lg:row-span-3 lg:grid lg:grid-rows-subgrid lg:gap-y-0">
      <div className="flex items-center gap-4">
        {/* The white tile keeps the letters inside the logos readable on the dark theme */}
        <span className="shrink-0 rounded-lg bg-white dark:p-1.5">
          <Logo aria-hidden color={color} className="size-12 dark:size-9" />
        </span>
        <div>
          <h3 className="text-xl">{list.name}</h3>
          <p className="tabular-nums" aria-live="polite">
            {loaded
              ? `${info.rules.toLocaleString(language)} ${t('card.rules')}`
              : t(info === 'loading' ? 'card.loading' : 'card.unavailable')}
          </p>
        </div>
      </div>
      <p className="mt-5 mb-6 leading-relaxed">{t(`card.about.${list.id}`)}</p>

      <div>
        <div className="flex flex-wrap gap-2">
          <a href={subscribeLink(list.url)} onClick={() => setPressed(true)} className="button button-primary flex-1 px-3">
            {t('card.subscribe')}
            <span className="sr-only">&nbsp;{list.name}</span>
          </a>
          <CopyUrl list={list} />
        </div>

        {/* A page cannot tell whether an ad blocker caught the click, so say what to do either way */}
        <p role="status" className={pressed ? 'mt-3 text-sm leading-relaxed text-ink' : 'sr-only'}>
          {pressed && t('card.pressed')}
        </p>

        {info === 'failed' && (
          <p className="mt-4 text-sm leading-relaxed">
            {t('card.loadFailed')}{' '}
            <button
              type="button"
              className="link min-h-11"
              onClick={() => {
                setInfo('loading')
                setAttempt(attempt + 1)
              }}
            >
              {t('card.retry')}
              <span className="sr-only">&nbsp;{list.name}</span>
            </button>
          </p>
        )}

        <p className="mt-3 flex flex-wrap gap-x-6">
          <a
            href={`#guide-${list.id}`}
            onClick={() => ((document.getElementById(`guide-${list.id}`) as HTMLDetailsElement).open = true)}
            className="link inline-flex min-h-11 items-center"
          >
            {t('card.guide')}
            <span className="sr-only">&nbsp;{list.name}</span>
          </a>
          <a href={list.site} className="link inline-flex min-h-11 items-center">
            {t('card.get')} {list.name}
          </a>
        </p>

        <details className="group mt-2 border-t border-line">
          <summary className="flex min-h-11 list-none items-center justify-between gap-3 pt-2 font-medium text-ink hover:text-accent [&::-webkit-details-marker]:hidden">
            <span>
              {t('card.details')}
              <span className="sr-only">&nbsp;{list.name}</span>
            </span>
            <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          {loaded && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 pt-2 text-sm [&>dd]:text-right [&>dd]:font-medium [&>dd]:text-ink [&>dd]:tabular-nums">
              <dt>{t('card.updated')}</dt>
              <dd>
                {info.updated.toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeZone: 'UTC' })}
              </dd>
              <dt>{t('card.version')}</dt>
              <dd>{info.version}</dd>
            </dl>
          )}
          <div className="mt-3">
            <UrlField list={list} />
          </div>
          <div className="mt-1 text-sm">
            {/* GitHub's own address opens as text, so the loaded copy is offered as a file */}
            <a
              href={loaded ? `data:text/plain;charset=utf-8,${encodeURIComponent(info.text)}` : list.url}
              download={list.url.split('/').pop()}
              className="link inline-flex min-h-11 items-center"
            >
              {t('card.download')}
            </a>
            <p>{t('card.downloadNote')}</p>
          </div>
        </details>
      </div>
    </article>
  )
}

import { SiAdblockplus, SiAdblockplusHex, SiAdguard, SiAdguardHex, SiUblockorigin, SiUblockoriginHex } from '@icons-pack/react-simple-icons'
import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { readList, subscribeLink, type FilterList, type ListInfo } from '../data/filterLists'
import { useI18n } from '../hooks/useI18n'

const LOGOS = {
  ublock: [SiUblockorigin, SiUblockoriginHex],
  abp: [SiAdblockplus, SiAdblockplusHex],
  adguard: [SiAdguard, SiAdguardHex],
} as const

export default function ListCard({ list }: { list: FilterList }) {
  const { t, language } = useI18n()
  const [info, setInfo] = useState<ListInfo | 'loading' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  const field = useRef<HTMLInputElement>(null)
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

  useEffect(() => {
    if (copy !== 'copied') return
    const timer = setTimeout(() => setCopy('idle'), 2500)
    return () => clearTimeout(timer)
  }, [copy])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(list.url)
      setCopy('copied')
    } catch {
      field.current?.select()
      setCopy('failed')
    }
  }

  const facts = loaded && [
    [t('card.rules'), info.rules.toLocaleString(language)],
    [
      t('card.updated'),
      info.updated.toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeZone: 'UTC' }),
    ],
    [t('card.version'), info.version],
  ]

  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-gray-900 lg:row-span-3 lg:grid lg:grid-rows-subgrid lg:gap-y-0">
      <h3 className="flex items-center gap-3 text-xl">
        {/* The white tile keeps the letters inside the logos readable on the dark theme */}
        <span className="shrink-0 rounded-md bg-white p-1">
          <Logo aria-hidden color={color} className="size-7" />
        </span>
        {list.name}
      </h3>
      <p className="mt-3 mb-5 leading-relaxed">{t(`card.about.${list.id}`)}</p>

      <div>
        <a href={subscribeLink(list.url)} className="button button-primary w-full">
          {t('card.subscribe')} <span className="sr-only">&nbsp;{list.name}</span>
        </a>

        <div className="mt-5 min-h-22 text-sm" aria-live="polite">
          {facts && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              {facts.map(([label, value]) => (
                <div key={label} className="col-span-2 grid grid-cols-subgrid">
                  <dt>{label}</dt>
                  <dd className="text-right font-medium text-gray-900 tabular-nums dark:text-white">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {info === 'loading' && <p>{t('card.loading')}</p>}
          {info === 'failed' && (
            <>
              <p>{t('card.loadFailed')}</p>
              <button
                type="button"
                className="link min-h-11"
                onClick={() => {
                  setInfo('loading')
                  setAttempt(attempt + 1)
                }}
              >
                {t('card.retry')}
              </button>
            </>
          )}
        </div>

        <label htmlFor={`url-${list.id}`} className="mt-4 block text-sm font-medium text-gray-900 dark:text-white">
          {t('card.link')}
        </label>
        <div className="mt-2 flex gap-2">
          <input
            ref={field}
            id={`url-${list.id}`}
            readOnly
            value={list.url}
            onFocus={(event) => event.target.select()}
            className="min-h-11 w-0 flex-1 rounded-lg border border-gray-300 bg-gray-50 px-3 text-base sm:text-sm dark:border-gray-700 dark:bg-gray-950"
          />
          <button type="button" onClick={copyLink} className="button button-secondary shrink-0 px-3 text-sm">
            {copy === 'copied' ? (
              <Check aria-hidden className="size-4 text-green-700 dark:text-green-400" />
            ) : (
              <Copy aria-hidden className="size-4" />
            )}
            {t(copy === 'copied' ? 'card.copied' : 'card.copy')}
            <span className="sr-only">&nbsp;{list.name}</span>
          </button>
        </div>
        <p role="status" className={copy === 'failed' ? 'mt-2 text-sm text-red-700 dark:text-red-400' : 'sr-only'}>
          {copy !== 'idle' && t(copy === 'copied' ? 'card.copied' : 'card.copyFailed')}
        </p>

        <p className="mt-3 flex flex-wrap gap-x-5 text-sm">
          {/* GitHub's own address opens as text, so the loaded copy is offered as a file */}
          <a
            href={loaded ? `data:text/plain;charset=utf-8,${encodeURIComponent(info.text)}` : list.url}
            download={list.url.split('/').pop()}
            className="link inline-flex min-h-11 items-center"
          >
            {t('card.download')}
          </a>
          <a href={list.site} className="link inline-flex min-h-11 items-center">
            {t('card.get')} {list.name}
          </a>
        </p>
      </div>
    </article>
  )
}

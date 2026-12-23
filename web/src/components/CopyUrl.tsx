import { Check, Copy } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type { FilterList } from '../data/filterLists'
import { useI18n } from '../hooks/useI18n'

export function UrlField({ list, autoFocus }: { list: FilterList; autoFocus?: boolean }) {
  const { t } = useI18n()
  const id = useId()

  return (
    <div className="basis-full">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {t('card.link')}
        <span className="sr-only">&nbsp;{list.name}</span>
      </label>
      <textarea
        id={id}
        readOnly
        autoFocus={autoFocus}
        rows={3}
        value={list.url}
        onFocus={(event) => event.target.select()}
        className="mt-1 block field-sizing-content min-h-11 w-full resize-none rounded-lg border border-control bg-page px-3 py-2 text-base break-all text-ink sm:text-sm"
      />
    </div>
  )
}

/** Place in a wrapping flex row: when copying is refused, the URL appears on its own line, selected */
export default function CopyUrl({ list, className = '' }: { list: FilterList; className?: string }) {
  const { t } = useI18n()
  const [result, setResult] = useState<'copied' | 'copyFailed' | null>(null)

  useEffect(() => {
    if (result !== 'copied') return
    const timer = setTimeout(() => setResult(null), 2500)
    return () => clearTimeout(timer)
  }, [result])

  const copy = async () => {
    setResult(null)
    try {
      await navigator.clipboard.writeText(list.url)
      setResult('copied')
    } catch {
      setResult('copyFailed')
    }
  }

  return (
    <>
      <button type="button" onClick={copy} className={`button button-quiet min-w-32 px-3 ${className}`}>
        {result === 'copied' ? <Check aria-hidden className="size-5 text-success" /> : <Copy aria-hidden className="size-5" />}
        {t(result === 'copied' ? 'card.copied' : 'card.copy')}
        <span className="sr-only">&nbsp;{list.name}</span>
      </button>
      <p role="status" className={result === 'copyFailed' ? 'basis-full text-sm text-danger' : 'sr-only'}>
        {result && t(`card.${result}`)}
      </p>
      {result === 'copyFailed' && <UrlField list={list} autoFocus />}
    </>
  )
}

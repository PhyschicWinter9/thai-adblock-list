const RAW = 'https://raw.githubusercontent.com/PhyschicWinter9/thai-adblock-list/main/subscription/'

/** Subscribers depend on these addresses, so they must never change */
export const FILTER_LISTS = [
  { id: 'ublock', name: 'uBlock Origin', url: `${RAW}thai-adblock-list-ublockorigin.txt`, site: 'https://addons.mozilla.org/firefox/addon/ublock-origin/' },
  { id: 'abp', name: 'Adblock Plus', url: `${RAW}thai-adblock-list-adblockplus.txt`, site: 'https://adblockplus.org/' },
  { id: 'adguard', name: 'AdGuard', url: `${RAW}thai-adblock-list-adguard.txt`, site: 'https://adguard.com/' },
] as const

export type FilterList = (typeof FILTER_LISTS)[number]

/** All three ad blockers catch clicks on this kind of link and ask the user to confirm */
export const subscribeLink = (url: string): string =>
  `abp:subscribe?location=${encodeURIComponent(url)}&title=${encodeURIComponent('Thai Adblock List')}`

export interface ListInfo {
  rules: number
  version: string
  updated: Date
  text: string
}

/** Read a published list. Throws when the text is not one, such as an error page. */
export function readList(text: string): ListInfo {
  const version = /^! Version: (.+)$/m.exec(text)?.[1]?.trim()
  const date = /^! Last modified: (\d\d)-(\d\d)-(\d{4})/m.exec(text)
  const rules = text.split('\n').filter((line) => line.trim() && !/^[![]/.test(line)).length
  if (!version || !date || rules === 0) throw new Error('Not a filter list')
  return { rules, version, updated: new Date(Date.UTC(+date[3], +date[2] - 1, +date[1])), text }
}

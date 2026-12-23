import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { it } from 'node:test'
import { FILTER_LISTS, readList, subscribeLink } from '../src/data/filterLists.ts'

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')
const load = (language: string) => JSON.parse(read(`../src/i18n/locales/${language}.json`))

const flatten = (value: unknown, path = ''): [string, unknown][] =>
  value !== null && typeof value === 'object'
    ? Object.entries(value).flatMap(([key, child]) => flatten(child, `${path}.${key}`))
    : [[path, value]]

it('keeps the public subscription addresses and points them at published files', () => {
  const base = 'https://raw.githubusercontent.com/PhyschicWinter9/thai-adblock-list/main/'
  const files = FILTER_LISTS.map(({ url }) => url.replace(base, ''))
  assert.deepEqual(files, [
    'subscription/thai-adblock-list-ublockorigin.txt',
    'subscription/thai-adblock-list-adblockplus.txt',
    'subscription/thai-adblock-list-adguard.txt',
  ])
  for (const file of files) assert.ok(existsSync(new URL(`../../${file}`, import.meta.url)), file)
})

it('builds subscribe links that carry the exact address and a title', () => {
  for (const { url } of FILTER_LISTS) {
    const link = new URL(subscribeLink(url))
    assert.equal(link.protocol, 'abp:')
    assert.equal(link.searchParams.get('location'), url)
    assert.equal(link.searchParams.get('title'), 'Thai Adblock List')
  }
})

it('reads every published list', () => {
  for (const { url } of FILTER_LISTS) {
    const info = readList(read(`../../subscription/${url.split('/').pop()}`))
    assert.ok(info.rules > 100)
    assert.ok(!Number.isNaN(info.updated.getTime()))
  }
})

it('counts rules only, with either line ending', () => {
  const text = '[uBlock Origin]\n! Version: 1.3-04102026\n! Last modified: 04-10-2026\n\n! note\n##.ad\n||a.com^\n'
  for (const list of [text, text.replaceAll('\n', '\r\n')]) {
    const { rules, version, updated } = readList(list)
    assert.deepEqual([rules, version, updated.toISOString().slice(0, 10)], [2, '1.3-04102026', '2026-10-04'])
  }
})

it('refuses text that is not a list', () => {
  for (const text of ['', '404: Not Found', '<!doctype html><title>x</title>']) assert.throws(() => readList(text))
})

it('has the same texts in English and Thai, none empty', () => {
  const [en, th] = [flatten(load('en')), flatten(load('th'))]
  assert.deepEqual(th.map(([key]) => key), en.map(([key]) => key))
  for (const [key, value] of [...en, ...th]) assert.ok(typeof value === 'string' && value.trim(), key)
  assert.deepEqual(en.filter(([, value]) => /[\u0E00-\u0E7F]/.test(String(value))), [])
})

it('uses only texts that exist', () => {
  const keys = flatten(load('en')).map(([key]) => key.slice(1))
  const directory = new URL('../src/components/', import.meta.url)
  for (const file of readdirSync(directory)) {
    for (const [, key = ''] of read(`../src/components/${file}`).matchAll(/'([a-z]+\.[A-Za-z.]+)'/g)) {
      assert.ok(keys.some((known) => known === key || known.startsWith(`${key}.`)), `${file}: ${key}`)
    }
  }
})

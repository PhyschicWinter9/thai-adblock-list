import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { StaticNetFilteringEngine } from '@gorhill/ubo-core';
import { contentTypes } from 'adblockpluscore/lib/contentTypes.js';
import { Filter } from 'adblockpluscore/lib/filterClasses.js';
import { CombinedMatcher } from 'adblockpluscore/lib/matcher.js';
import { parseURL } from 'adblockpluscore/lib/url.js';
import { LEGACY, ROOT, SOURCE, Workspace, readText, rulesOf } from './helpers.js';

/** Lists generated from the real source, matched by the engines that will load them. */
type Type = 'image' | 'media' | 'script' | 'stylesheet' | 'xmlhttprequest' | 'popup';
type Blocks = (url: string, page: string, type: Type) => boolean;

const isNetwork = (rule: string): boolean => !/#[@?$%]*#|#@?%#/.test(rule);
const engines: Record<string, Blocks> = {};
const lists: Record<string, string[]> = {};
let ubo: StaticNetFilteringEngine;
let workspace: Workspace;
let outputs: Record<string, string>;

before(async () => {
  const { Engine, Request, RequestType } = await import('@adguard/tsurlfilter');
  const { StaticNetFilteringEngine } = await import('@gorhill/ubo-core');
  const adguardTypes = {
    image: RequestType.Image,
    media: RequestType.Media,
    script: RequestType.Script,
    stylesheet: RequestType.Stylesheet,
    xmlhttprequest: RequestType.XmlHttpRequest,
    popup: RequestType.Document,
  };
  workspace = new Workspace(readText(`${ROOT}/${SOURCE}`));
  outputs = workspace.seed();
  const uboText = outputs['thai-adblock-list-ublockorigin.txt'] ?? '';
  lists['uBlock Origin'] = rulesOf(uboText);
  lists['Adblock Plus'] = rulesOf(outputs['thai-adblock-list-adblockplus.txt'] ?? '');
  lists['AdGuard'] = rulesOf(outputs['thai-adblock-list-adguard.txt'] ?? '');

  ubo = await StaticNetFilteringEngine.create();
  await ubo.useLists([{ name: 'list', raw: uboText }]);
  engines['uBlock Origin'] = (url, page, type) => ubo.matchRequest({ originURL: page, url, type }) === 1;

  const matcher = new CombinedMatcher();
  lists['Adblock Plus'].filter(isNetwork).forEach((rule) => matcher.add(Filter.fromText(rule)));
  engines['Adblock Plus'] = (url, page, type) =>
    matcher.match(parseURL(url), contentTypes[type.toUpperCase()] ?? 0, new URL(page).hostname)?.type === 'blocking';

  const adguard = Engine.createSync({ filters: [{ id: 1, content: lists['AdGuard'].join('\n') }] });
  engines['AdGuard'] = (url, page, type) => {
    const result = adguard.matchRequest(new Request(url, page, adguardTypes[type]));
    const popupRule = result.getPopupRule();
    if (type === 'popup') return popupRule !== null;
    // Like AdGuard's extension: a $popup rule closes new tabs and never blocks page resources.
    const rule = result.getBasicResult();
    return rule !== null && rule !== popupRule && !rule.isAllowlist();
  };
});

after(() => workspace?.remove());

const MUST_ALLOW: [string, string, Type][] = [
  // FP-1: general link shorteners
  ['https://cutt.ly/scripts/jquery.js', 'https://cutt.ly/', 'script'],
  ['https://cutt.ly/css/style_c.css', 'https://cutt.ly/', 'stylesheet'],
  ['https://shorturl.asia/app.js', 'https://shorturl.asia/', 'script'],
  // FP-2: the site itself, look-alike hosts and URLs that mention it
  ['https://koyso.com/app.js', 'https://koyso.com/', 'script'],
  ['https://koyso.com/app.css', 'https://koyso.com/', 'stylesheet'],
  ['https://koyso.com/cover.png', 'https://koyso.com/', 'image'],
  ['https://notkoyso.com/app.js', 'https://notkoyso.com/', 'script'],
  ['https://www.google.com/s2/favicons?domain=koyso.com', 'https://example.org/', 'image'],
  // Media-only rules must not affect other resources
  ['https://2499hd.com/poster.jpg', 'https://2499hd.com/', 'image'],
  ['https://lh3.googleusercontent.com/profile/picture/1', 'https://pantip.com/', 'image'],
];

const MUST_BLOCK: [string, string, Type][] = [
  ['https://joker123zone.com/a.js', 'https://example.org/', 'script'],
  ['https://media.income88.com/banner.png', 'https://esgameservers.com/', 'image'],
  ['https://googles.video/ad.mp4', 'https://example.org/', 'media'],
  ['https://2499hd.com/ad.mp4', 'https://example.org/', 'media'],
  ['https://cdend.com/ad.mp4', 'https://example.org/', 'media'],
  ['https://cdend.com/ad.m3u8', 'https://example.org/', 'xmlhttprequest'],
  ['https://www.24hd.media/wp-content/uploads/2025/06/x-animated-1.webp', 'https://www.24hd.media/', 'image'],
  ['https://cdn.nanamovies.co/banner.gif', 'https://nanamovies.co/', 'image'],
];

for (const engine of ['uBlock Origin', 'Adblock Plus', 'AdGuard']) {
  describe(`effective filtering: ${engine}`, () => {
    for (const [url, page, type] of MUST_ALLOW) {
      it(`allows ${type} ${url}`, () => assert.equal(engines[engine]?.(url, page, type), false));
    }
    for (const [url, page, type] of MUST_BLOCK) {
      it(`blocks ${type} ${url}`, () => assert.equal(engines[engine]?.(url, page, type), true));
    }
  });
}

describe('effective filtering: page loads and popups', () => {
  // uBlock Origin tests page loads against untyped rules with the internal type "no_type".
  for (const url of ['https://cutt.ly/abc', 'https://shorturl.asia/abc', 'https://koyso.com/']) {
    it(`uBlock Origin does not strict-block ${url}`, () =>
      assert.equal(ubo.matchRequest({ originURL: url, url, type: 'no_type' }), 0));
  }
  it('still blocks popups to koyso.com', () => {
    for (const [name, blocks] of Object.entries(engines)) {
      assert.equal(blocks('https://koyso.com/x', 'https://example.org/', 'popup'), true, name);
    }
  });
});

describe('legacy subscription from the real source', () => {
  it('holds only current rules, without embedded images', () => {
    const legacy = outputs[LEGACY] ?? '';
    const source = new Set(rulesOf(readText(`${ROOT}/${SOURCE}`)).map((rule) => rule.trim()));
    assert.ok(rulesOf(legacy).length > 200);
    assert.deepEqual(rulesOf(legacy).filter((rule) => !source.has(rule)), []);
    assert.doesNotMatch(legacy, /data:image|base64/i);
    assert.ok(legacy.length < 100_000, `${legacy.length} bytes`);
  });
  it('domains.txt holds only well-formed host names', () => {
    const domains = rulesOf(outputs['domains.txt'] ?? '');
    assert.ok(domains.length > 0);
    assert.deepEqual(domains.filter((domain) => !/^(?:[a-z0-9_-]+\.)+[a-z0-9-]+$/.test(domain)), []);
  });
});

/** RULE-3: [removed rule, the rule that already does its work] */
const COVERED: [string, string][] = [
  ['||cdend.com^$media', '||cdend.com^$media,xmlhttprequest'],
  ['www.suba-anime.com##.figure02', 'suba-anime.com##.figure02'],
  [
    'www.esgameservers.com##.elementor-section-height-default.elementor-section-boxed.elementor-element-4129fada.elementor-element.elementor-top-section.elementor-section',
    'esgameservers.com##.elementor-section-height-default.elementor-section-boxed.elementor-element-4129fada.elementor-element.elementor-top-section.elementor-section',
  ],
  ['www.upgamepc.com##.hentry.bar.post > div > .ap_container.google-auto-placed', 'www.upgamepc.com##.google-auto-placed'],
  ['www.upgamepc.com##.hentry.bar.post > .ap_container.google-auto-placed', 'www.upgamepc.com##.google-auto-placed'],
  ['9.9nung.com###contenedor > .adsnon-zone', '9.9nung.com##.adsnon-zone'],
  ['9.9nung.com##.nx-story-text > aside.adsnon-zone', '9.9nung.com##.adsnon-zone'],
  ['9.9nung.com##.nx-col-main > .adsnon-zone', '9.9nung.com##.adsnon-zone'],
];

describe('redundant rules (RULE-3)', () => {
  it('has no repeated rule in the source', () => {
    const rules = rulesOf(readText(`${ROOT}/${SOURCE}`)).map((rule) => rule.trim());
    assert.deepEqual(rules.filter((rule, index) => rules.indexOf(rule) !== index), []);
  });
  it('drops only rules whose covering rule is still published', () => {
    for (const [name, rules] of Object.entries(lists)) {
      for (const [removed, covering] of COVERED) {
        assert.ok(!rules.includes(removed), `${name}: ${removed}`);
        assert.ok(rules.includes(covering), `${name}: ${covering}`);
      }
    }
  });
});

describe('cosmetic rules', () => {
  it('never hides the JW Player video element (FP-3)', () => {
    // JW Player sets className = 'jw-video jw-reset' on its main <video>.
    for (const [name, rules] of Object.entries(lists)) {
      const bad = rules.filter((rule) => /##(\w*)(\.jw-(video|reset))+$/.test(rule));
      assert.deepEqual(bad, [], name);
    }
  });
  it('ships the znid overlay rule to every engine (RULE-2)', () => {
    for (const [name, rules] of Object.entries(lists)) {
      assert.ok(rules.includes('##div[znid][style*="z-index: 2147483647"]'), name);
    }
  });
  it('targets the corrected domains (RULE-1)', () => {
    const rules = lists['uBlock Origin'] ?? [];
    assert.ok(rules.includes('9.9nung.com##.adsnon-zone'));
    assert.ok(rules.some((rule) => rule.startsWith('www.24hd.media##.e-child.e-con')));
    assert.deepEqual(rules.filter((rule) => /\.com\.com|\.mediat/.test(rule)), []);
  });
  it('follows a site that moved to a new domain (RULE-4)', () => {
    // es6-features.org redirects every path to manga168x.com, so its own rules never run.
    for (const [name, rules] of Object.entries(lists)) {
      assert.ok(rules.includes('manga168x.com##.banner-grid'), name);
      assert.deepEqual(rules.filter((rule) => rule.includes('es6-features.org')), [], name);
    }
  });
});

/** A "todo" test shows a problem that only the maintainer may fix. Remove "todo" together with the rule change. */
describe('reviewed rule changes (Phase 03)', () => {
  const todo = 'awaiting maintainer approval';
  it('P1: does not hide the 19th game post on loadgame-pc.com', () => {
    assert.ok(!(lists['uBlock Origin'] ?? []).includes('www.loadgame-pc.com##div:nth-of-type(19)'));
  });
  it('P2: reaches esgameservers.com, where the www address redirects', () => {
    assert.ok((lists['uBlock Origin'] ?? []).includes('esgameservers.com##.elementor-location-footer.elementor-18.elementor'));
  });
  it('P3: allows an ordinary WebP image on 24hd.media', { todo }, () => {
    const poster = 'https://www.24hd.media/wp-content/uploads/2025/06/movie-poster.webp';
    for (const [name, blocks] of Object.entries(engines)) {
      assert.equal(blocks(poster, 'https://www.24hd.media/', 'image'), false, name);
    }
  });
});

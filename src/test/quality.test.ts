import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { reviewRules } from '../lib/quality.js';
import { loadEngineChecks, validateOutput } from '../lib/validation.js';
import type { EngineChecks } from '../types/index.js';
import { Workspace } from './helpers.js';

let checks: EngineChecks;
before(async () => {
  checks = await loadEngineChecks();
});

const review = (...rules: string[]): string[] =>
  reviewRules(rules, checks.adBlockPlus).map(({ level, line, message }) => `${level} ${line}: ${message}`);

describe('quality review: overlap', () => {
  const covered: [string, string, string][] = [
    ['identical rule', '||a.com^$media', '||a.com^$media'],
    ['more resource types', '||a.com^$media', '||a.com^$media,xmlhttprequest'],
    ['whole host', '||a.com/v/ad.mp4$media', '||a.com^$media'],
    ['parent host', '||cdn.a.com/x.gif$image', '||a.com^$image'],
    ['wider file pattern', '||a.com/06/*-animated-*.webp$image', '||a.com/06/*.webp$image'],
    ['parent domain', 'www.a.com##.ad', 'a.com##.ad'],
    ['fewer conditions', 'a.com##div.ad.big', 'a.com##.ad'],
    ['hidden ancestor', 'a.com##.box > iframe', 'a.com##.box'],
  ];
  for (const [name, narrow, broad] of covered) {
    it(`reports: ${name}`, () => {
      assert.ok(review(narrow, broad).some((line) => /^INFO \d: already covered by line \d/.test(line)));
    });
  }

  // The first rule must not be reported as covered by the second.
  const separate: [string, string, string][] = [
    ['other host', '||2499hd.com^$media', '||cdend.com^$media,xmlhttprequest'],
    ['look-alike host', '||nota.com^$media', '||a.com^$media'],
    ['other type', '||a.com^$media', '||a.com^$image'],
    ['limited to one site', '||a.com/x.gif$image', '||a.com/*.gif$image,domain=b.com'],
    ['popup only', '||a.com^$popup', '||a.com^'],
    ['exception', '@@||a.com/x.gif$image', '||a.com^$image'],
    ['open-ended host', '||a.com$media', '||a.com^$media'],
    ['sibling selector', 'a.com##.box + .ad', 'a.com##.box'],
    ['narrower domain', 'a.com##.ad', 'www.a.com##.ad'],
    ['excluded site', 'www.a.com##.ad', 'a.com,~www.a.com##.ad'],
    ['other position', 'a.com##.ad:nth-of-type(1)', 'a.com##.ad:nth-of-type(2)'],
    ['escaped class', 'a.com##.sm\\:flex', 'a.com##.sm'],
    ['shadow or procedural part', 'a.com##.ad:has-text(x) > b', 'a.com##.ad:has-text(y)'],
  ];
  for (const [name, first, second] of separate) {
    it(`stays silent: ${name}`, () => {
      assert.deepEqual(review(first, second).filter((line) => line.startsWith('INFO 1: already covered')), []);
    });
  }
});

describe('quality review: risks', () => {
  const cases: [string, RegExp][] = [
    ['||a.com^$media', /^WARNING 1: .*every site/],
    ['||a.com/2025/06/*.webp$image', /^WARNING 1: .*every \.webp/],
    ['##.promo', /^WARNING 1: .*every site/],
    ['a.com##div:nth-of-type(19)', /^WARNING 1: .*no class, ID or attribute/],
    ['a.com##.m-0.row', /^WARNING 1: .*layout/],
    ['a.com##.sm\\:gap-3.gap-2.grid-cols-2.grid', /^WARNING 1: .*layout/],
    ['a.com##+js(no-window-open-if)', /^WARNING 1: .*every new window/],
    ['a.com##.banner:nth-of-type(2)', /^INFO 1: .*position/],
    ['a.com##.elementor-element-21c1940', /^INFO 1: .*Elementor/],
    ['a.com##.ad:remove()', /^INFO 1: .*Adblock Plus/],
    ['a.com##+js(aopr, document.onclick)', /^INFO 1: .*Adblock Plus/],
  ];
  for (const [rule, expected] of cases) {
    it(`flags ${rule}`, () => assert.ok(review(rule).some((line) => expected.test(line)), review(rule).join('\n')));
  }
  for (const rule of ['a.com###ads-popup', '||a.com^', '||a.com/ad.mp4$media', 'a.com##.m-0.row.ad_head', '! a.com##.row', '']) {
    it(`says nothing about ${rule || 'an empty line'}`, () => assert.deepEqual(review(rule), []));
  }
});

describe('quality review: never changes the result', () => {
  it('reports findings but passes the check and keeps every rule', () => {
    const workspace = new Workspace('||a.com^$media\n||a.com/v/ad.mp4$media\nb.com##.m-0.row\n');
    try {
      const { code, log } = workspace.run({ ALLOW_NO_BASELINE: '1' }, ['--check']);
      assert.equal(code, 0, log);
      assert.match(log, /WARNING line 3: .*b\.com##\.m-0\.row/);
      const published = workspace.seed()['thai-adblock-list-ublockorigin.txt'] ?? '';
      for (const rule of ['||a.com^$media', '||a.com/v/ad.mp4$media', 'b.com##.m-0.row']) {
        assert.ok(published.split('\n').includes(rule), rule);
      }
    } finally {
      workspace.remove();
    }
  });
  it('refuses to publish a rule that differs from the source', () => {
    assert.throws(
      () => validateOutput('list.txt', '[x]\n||a.com^\n', () => null, ['||a.com/ad.js'], 10),
      /not in the source/
    );
  });
});

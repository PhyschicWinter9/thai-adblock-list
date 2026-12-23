import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { extractDomains } from '../lib/utils.js';
import { APPROVAL, LEGACY, OUTPUTS, ROOT, SOURCE, Workspace, readText } from './helpers.js';

const FIXTURE = readText(`${ROOT}/src/test/fixtures/source.txt`);
const without = (count: number): string =>
  FIXTURE.split('\n').filter((line) => !/^example\.org##/.test(line) || count-- <= 0).join('\n');

let workspace: Workspace;
let published: Record<string, string>;

beforeEach(() => {
  workspace = new Workspace(FIXTURE);
  published = workspace.seed();
});
afterEach(() => workspace.remove());

const assertUnchanged = (): void => {
  assert.deepEqual(workspace.outputs(), published);
  assert.equal(fs.existsSync(workspace.path('subscription.txn')), false, 'staging folder left behind');
};

describe('golden output', () => {
  for (const name of OUTPUTS.filter((output) => output !== LEGACY)) {
    it(name, () => {
      const stable = (published[name] ?? '')
        .replace(/^(! Version: [\d.]+-)\d{8}$/m, '$1DDMMYYYY')
        .replace(/^(! (?:Last modified|Created): )[\d-]{10}$/m, '$1DD-MM-YYYY');
      const golden = `${ROOT}/src/test/fixtures/golden/${name}`;
      if (process.env['UPDATE_GOLDEN']) fs.writeFileSync(golden, stable);
      assert.equal(stable, readText(golden));
    });
  }
});

describe('reproducible output', () => {
  const settings: Record<string, Record<string, string>> = {
    'the same settings': {},
    'a Thai locale': { LANG: 'th_TH.UTF-8', LC_ALL: 'th_TH.UTF-8' },
    'the earliest time zone': { TZ: 'Etc/GMT+12' },
    'the latest time zone': { TZ: 'Pacific/Kiritimati' }, // 26 hours ahead, so always another local date
  };
  for (const [name, env] of Object.entries(settings)) {
    it(`is byte-identical with ${name}`, () => {
      fs.rmSync(workspace.path('subscription'), { recursive: true });
      assert.equal(workspace.run({ ...env, ALLOW_NO_BASELINE: '1' }).code, 0);
      assertUnchanged();
    });
  }
  it('is byte-identical for Windows line endings and a byte order mark', () => {
    workspace.write(SOURCE, `\ufeff${FIXTURE.replace(/\n/g, '\r\n')}`);
    fs.rmSync(workspace.path('subscription'), { recursive: true });
    assert.equal(workspace.run({ ALLOW_NO_BASELINE: '1' }).code, 0);
    assertUnchanged();
  });

  /** Pretend that the lists were published on an earlier day */
  const age = (): void => {
    for (const name of OUTPUTS) {
      const old = (published[name] ?? '')
        .replace(/^(! Version: [\d.]+-)\d{8}$/m, '$101012020')
        .replace(/^(! (?:Last modified|Created): )[\d-]{10}$/m, '$101-01-2020');
      workspace.write(`subscription/${name}`, old);
    }
    published = workspace.outputs();
  };
  it('keeps the published files and their date when no filter changed', () => {
    age();
    const { code, log } = workspace.run();
    assert.equal(code, 0, log);
    assert.match(log, /No filter changes/);
    assertUnchanged();
  });
  it('gives every file a new date when a filter changed', () => {
    age();
    workspace.write(SOURCE, `${FIXTURE}\nexample.com##.new-ad\n`);
    assert.equal(workspace.run().code, 0);
    const outputs = workspace.outputs();
    for (const name of OUTPUTS) assert.doesNotMatch(outputs[name] ?? '', /01-?01-?2020/, name);
    assert.equal(outputs[LEGACY], outputs['thai-adblock-list-adblockplus.txt']);
  });
});

describe('rules keep their exact text, order and section', () => {
  const list = (name: string): string[] => (workspace.outputs()[name] ?? '').split('\n');
  const body = (name: string): string[] => list(name).slice(list(name).indexOf('! == one =='), -1);
  it('publishes them as written', () => {
    const lines = [
      '! == one ==',
      'z.example.com##div[title="a  b"]',
      '/ads[a-z]{2,}\\/x/$script,domain=example.com|~sub.example.com',
      '@@||z.example.com^$image,domain=example.org',
      '! == two ==',
      'a.example.com##.ad:has-text(/Ad  by/)',
      "a.example.com##+js(set-cookie, a, 'b  c')",
      '||a.example.com/*.gif$image,third-party',
      '! == two ==',
      'a.example.com#@#.ad',
      ...Array.from({ length: 30 }, (_, index) => `||filler${index}.com^`), // Adblock Plus may only miss 10%
    ];
    workspace.write(SOURCE, [...lines, 'z.example.com##div[title="a  b"]', ''].join('\r\n'));
    const { code, log } = workspace.run({ ALLOW_NO_BASELINE: '1', RULE_BASELINE_FILE: workspace.path('none') });
    assert.equal(code, 0, log);
    assert.deepEqual(body('thai-adblock-list-ublockorigin.txt'), lines, 'only the repeated rule is dropped');
    assert.deepEqual(body('thai-adblock-list-adguard.txt'), lines);
  });
  for (const directive of ['!#if env_mobile', '!#include other.txt', '!+ PLATFORM(windows)']) {
    it(`refuses ${directive}, because some adblockers would ignore it`, () => {
      workspace.write(SOURCE, `${FIXTURE}\n${directive}\nexample.com##.x\n`);
      const { code, log } = workspace.run();
      assert.notEqual(code, 0);
      assert.match(log, /apply the rule everywhere/);
      assertUnchanged();
    });
  }
});

describe('invalid source exits non-zero and keeps published files', () => {
  const cases: Record<string, string | Buffer> = {
    'empty file': '',
    'whitespace only': ' \n\n',
    'comments only': '! nothing here\n! still nothing\n',
    'HTML error page': '<!DOCTYPE html>\n<html><body>404 not found</body></html>\n',
    'plain-text error': '404: Not Found',
    'conflict markers': `<<<<<<< HEAD\n${FIXTURE}\n=======\n${FIXTURE}\n>>>>>>> dev\n`,
    'invalid selector': `${FIXTURE}\nexample.com##div[\n`,
    'malformed domain': `${FIXTURE}\n||bad domain^\n`,
    'unknown modifier': `${FIXTURE}\n||example.com^$nosuch\n`,
    'UTF-16': Buffer.from(FIXTURE, 'utf16le'),
    'invalid UTF-8': Buffer.concat([Buffer.from(FIXTURE), Buffer.from([0x21, 0xff, 0xfe, 0x0a])]),
    'truncated file': FIXTURE.slice(0, 150),
  };
  for (const [name, content] of Object.entries(cases)) {
    it(name, () => {
      workspace.write(SOURCE, content);
      assert.notEqual(workspace.run().code, 0);
      assertUnchanged();
    });
  }
  it('missing file', () => {
    fs.rmSync(workspace.path(SOURCE));
    assert.notEqual(workspace.run().code, 0);
    assertUnchanged();
  });
});

describe('partial generation failure', () => {
  for (const name of OUTPUTS) {
    it(`leaves every other file unchanged when ${name} cannot be replaced`, () => {
      const target = workspace.path(`subscription/${name}`);
      fs.rmSync(target);
      fs.mkdirSync(target);
      workspace.write(SOURCE, `${FIXTURE}\nexample.com##.new-ad\n`);
      // An explicit baseline makes sure the write itself is what fails.
      workspace.write('baseline.txt', published[OUTPUTS[0] ?? ''] ?? '');
      assert.notEqual(workspace.run({ RULE_BASELINE_FILE: 'baseline.txt' }).code, 0);
      for (const other of OUTPUTS.filter((o) => o !== name)) {
        assert.equal(fs.readFileSync(workspace.path(`subscription/${other}`), 'utf8'), published[other]);
      }
    });
  }
});

describe('rules Adblock Plus cannot use', () => {
  it('are left out whole, never rewritten into a broader rule', () => {
    const unsupported = [
      '||x.com/a.js$redirect=noopjs',
      '||x.com/b.js$script,redirect=noopjs',
      '||x.com/c.js$redirect=noopjs,script',
      '||x.com/d.js$script,redirect-rule=noopjs',
      '||x.com^$removeparam=utm',
      'x.com##+js(aopr, open)',
      'x.com#@#+js(aopr, open)',
      'x.com##.ad:remove()',
      'x.com##.ad:style(color: red)',
      'x.com##.ad:has-text(Ad)',
      'x.com##.ad:upward(2)',
      'x.com##.ad:matches-css(color: red)',
      'x.com##^script:has-text(ad)',
      'x.com#$#body { overflow: auto !important; }',
    ];
    const kept = Array.from({ length: 200 }, (_, index) => `||kept${index}.com^`);
    workspace.write(SOURCE, [...kept, ...unsupported].join('\n'));
    const { code, log } = workspace.run({ ALLOW_NO_BASELINE: '1', RULE_BASELINE_FILE: workspace.path('none') });
    assert.equal(code, 0, log);
    const outputs = workspace.outputs();
    for (const name of ['thai-adblock-list-adblockplus.txt', LEGACY]) {
      assert.doesNotMatch(outputs[name] ?? '', /x\.com/, name);
    }
    for (const rule of unsupported) {
      assert.ok((outputs['thai-adblock-list-ublockorigin.txt'] ?? '').split('\n').includes(rule), rule);
    }
  });
});

describe('exceptions Adblock Plus cannot use', () => {
  for (const rule of ['@@||example.org/player.js$script,to=example.org', '||ads.example.com^$badfilter']) {
    it(`stop publishing, because that list would block more: ${rule}`, () => {
      workspace.write(SOURCE, `${FIXTURE}\n${rule}\n`);
      const { code, log } = workspace.run();
      assert.notEqual(code, 0);
      assert.match(log, /Adblock Plus cannot use this exception/);
      assertUnchanged();
    });
  }
});

describe('subscription URLs', () => {
  it('serves the Adblock Plus list at the legacy URL', () => {
    assert.equal(published[LEGACY], published['thai-adblock-list-adblockplus.txt']);
  });

  it('replaces an outdated legacy file', () => {
    workspace.write('thai-adblock-list.txt', '[Adblock Plus 3.18]\n||old.example.com^\n');
    assert.equal(workspace.run().code, 0);
    assertUnchanged();
  });

  for (const readme of ['README.md', 'README-TH.md']) {
    it(`${readme} links only to generated lists`, () => {
      const links = [...readText(`${ROOT}/${readme}`).matchAll(/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/main\/([^\s)]+)/g)];
      assert.ok(links.length >= 4);
      const generated = OUTPUTS.map((name) => path.posix.join('subscription', name));
      for (const [, file] of links) assert.ok(generated.includes(file ?? ''), file);
    });
  }
});

describe('domains.txt', () => {
  it('warns against use as a DNS blocklist', () => {
    assert.match(published['domains.txt'] ?? '', /^! Do NOT use this file as a DNS or hosts blocklist/m);
  });

  const cases: Record<string, string[]> = {
    '||a.com^$script': ['a.com'],
    '||a.com/path/x.gif': ['a.com'],
    '||a.com|': ['a.com'],
    '||a.com?x=1': ['a.com'],
    '||a.com:8080^': ['a.com'],
    '@@||a.com^': ['a.com'],
    '||cdn.a.co*.gif$image': [],
    '||*.a.com^': [],
    'a.com,b.com##.ad': ['a.com', 'b.com'],
    'a.com,~b.a.com##.ad': ['a.com'],
    'a.com#@#.ad': ['a.com'],
    'a.com#?#.ad:-abp-has(.x)': ['a.com'],
    'a.com##+js(aopr, x)': ['a.com'],
    'a.*##.ad': [],
    '##.ad': [],
    '! ||a.com^': [],
    '/ads/banner.js': [],
    '/ads[0-9]+\\.com/##.ad': [],
    '||Example.COM^': ['example.com'],
    '||a.com.^': ['a.com'],
    '||1.2.3.4^': ['1.2.3.4'],
  };
  for (const [rule, domains] of Object.entries(cases)) {
    it(`${rule} -> ${domains.join(', ') || 'nothing'}`, () => assert.deepEqual(extractDomains([rule]), domains));
  }
});

describe('bulk rule-loss guard', () => {
  it('allows small removals', () => {
    workspace.write(SOURCE, without(1));
    assert.equal(workspace.run().code, 0);
  });

  it('rejects an unapproved bulk removal', () => {
    workspace.write(SOURCE, without(4));
    const { code, log } = workspace.run();
    assert.notEqual(code, 0);
    assert.match(log, /RULE_LOSS/);
    assertUnchanged();
  });

  it('counts rewritten rules as removed even when the total stays the same', () => {
    workspace.write(SOURCE, FIXTURE.replace(/^example\.org##/gm, 'example.net##'));
    assert.notEqual(workspace.run().code, 0);
    assertUnchanged();
  });

  it('accepts the approval printed in the error, for that removal only', () => {
    workspace.write(SOURCE, without(4));
    const digest = /"digest": "([0-9a-f]{64})"/.exec(workspace.run().log)?.[1];
    assert.ok(digest, 'the error must print the digest to approve');

    workspace.write(APPROVAL, JSON.stringify([{ digest, reason: '' }]));
    assert.notEqual(workspace.run().code, 0, 'an approval needs a reason');

    workspace.write(APPROVAL, JSON.stringify([{ digest, reason: 'sites closed' }]));
    workspace.write(SOURCE, without(4).replace('||ads.example.com^\n', ''));
    assert.notEqual(workspace.run().code, 0, 'a different removal needs its own approval');
    assertUnchanged();

    workspace.write(SOURCE, without(4));
    assert.equal(workspace.run().code, 0);
  });

  it('fails when there is nothing to compare with', () => {
    fs.rmSync(workspace.path('subscription'), { recursive: true });
    const { code, log } = workspace.run();
    assert.notEqual(code, 0);
    assert.match(log, /NO_BASELINE/);
  });
});

describe('--check', () => {
  it('validates without writing', () => {
    workspace.write(SOURCE, `${FIXTURE}\nexample.com##.new-ad\n`);
    assert.equal(workspace.run({}, ['--check']).code, 0);
    assertUnchanged();
  });
  it('fails on invalid rules', () => {
    workspace.write(SOURCE, `${FIXTURE}\nexample.com##div[\n`);
    assert.notEqual(workspace.run({}, ['--check']).code, 0);
  });
});

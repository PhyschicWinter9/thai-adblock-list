import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { LEGACY_FILE, publishFiles, recover } from '../lib/publish.js';

const FIRST = 'domains.txt';
const SECOND = 'thai-adblock-list-adguard.txt';
const NAMES = [FIRST, SECOND, LEGACY_FILE];
const files = (text: string): Map<string, string> => new Map(NAMES.map((name) => [name, `${text} ${name}\n`]));

const CLEAN = ['subscription', 'thai-adblock-list.txt'];

let root: string;
let out: string;

const state = (): Record<string, string> =>
  Object.fromEntries(
    NAMES.filter((name) => fs.existsSync(path.join(out, name))).map((name) => [name, fs.readFileSync(path.join(out, name), 'utf8')])
  );
const OLD = Object.fromEntries(files('old'));
const NEW = Object.fromEntries(files('new'));

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'thai-publish-'));
  out = path.join(root, 'subscription');
  publishFiles(out, files('old'));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

/** Fail when replacing the nth published file; `crash` also breaks everything after it, like a killed process. */
function failingRename(nth: number, crash = false): typeof fs {
  let publishes = 0;
  let dead = false;
  const guard = <A extends unknown[], R>(run: (...args: A) => R) => (...args: A): R => {
    if (dead) throw new Error('process killed');
    return run(...args);
  };
  return {
    ...fs,
    existsSync: guard(fs.existsSync),
    copyFileSync: guard(fs.copyFileSync),
    rmSync: guard(fs.rmSync),
    renameSync: guard((from: fs.PathLike, to: fs.PathLike) => {
      if (String(from).endsWith('.new') && ++publishes === nth) {
        dead = crash;
        throw new Error('EPERM: injected');
      }
      fs.renameSync(from, to);
    }),
  } as typeof fs;
}

/** Leave behind what a killed run would: new files in place, plus a journal and backups. */
function leaveInterrupted(journal: unknown, backups: Record<string, string> = {}): void {
  for (const name of NAMES) fs.writeFileSync(path.join(out, name), 'half\n');
  fs.mkdirSync(`${out}.txn`);
  for (const [name, text] of Object.entries(backups)) {
    fs.writeFileSync(path.join(`${out}.txn`, `${path.basename(name)}.old`), text);
  }
  fs.writeFileSync(`${out}.txn/journal.json`, typeof journal === 'string' ? journal : JSON.stringify(journal));
}
const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');
const HALF = Object.fromEntries(NAMES.map((name) => [name, 'half\n']));

describe('authorized outputs', () => {
  for (const name of ['../../escape.txt', '../package.json', 'other.txt', '../domains.txt', '/tmp/escape.txt']) {
    it(`refuses to publish ${name}`, () => {
      assert.throws(() => publishFiles(out, new Map([[name, 'x']])), { code: 'UNAUTHORIZED_OUTPUT' });
      assert.deepEqual(state(), OLD);
      assert.deepEqual(fs.readdirSync(root), CLEAN);
    });
  }
});

describe('damaged recovery data changes nothing', () => {
  const good = NAMES.map((name) => ({ name, sha256: sha256(OLD[name] ?? '') }));
  const cases: Record<string, [unknown, Record<string, string>]> = {
    'cut-off journal': ['[{"name":"dom', OLD],
    'journal of the wrong shape': [{ name: FIRST }, OLD],
    'journal entry without a checksum': [[{ name: FIRST }], OLD],
    'journal naming a file outside the project': [[...good, { name: '../../victim.txt', sha256: null }], OLD],
    'emptied backup': [good, { ...OLD, [FIRST]: '' }],
    'altered backup': [good, { ...OLD, [LEGACY_FILE]: 'old but edited\n' }],
    'missing backup': [good, { [FIRST]: OLD[FIRST] ?? '' }],
  };
  for (const [name, [journal, backups]] of Object.entries(cases)) {
    it(name, () => {
      const victim = path.join(root, '..', 'victim.txt');
      fs.writeFileSync(victim, 'precious');
      leaveInterrupted(journal, backups);
      assert.throws(() => recover(out), { code: 'RECOVERY_REQUIRED', message: /Nothing was changed/ });
      assert.throws(() => publishFiles(out, files('new')), /Nothing was changed/);
      assert.deepEqual(state(), HALF);
      assert.equal(fs.existsSync(`${out}.txn/journal.json`), true, 'evidence must be kept');
      assert.equal(fs.readFileSync(victim, 'utf8'), 'precious');
      fs.rmSync(victim);
    });
  }
  it('restores from an intact journal', () => {
    leaveInterrupted(good, OLD);
    assert.equal(recover(out), true);
    assert.deepEqual(state(), OLD);
  });
});

describe('one run at a time', () => {
  it('refuses to start while another process is publishing', () => {
    const other = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)']);
    try {
      fs.writeFileSync(`${out}.lock`, String(other.pid));
      assert.throws(() => publishFiles(out, files('new')), { code: 'BUSY' });
      assert.throws(() => recover(out), { code: 'BUSY' });
      assert.deepEqual(state(), OLD);
      assert.equal(fs.readFileSync(`${out}.lock`, 'utf8'), String(other.pid), 'the other lock must stay');
    } finally {
      other.kill();
    }
  });
  it('takes over a lock left by a dead process', async () => {
    const other = spawn(process.execPath, ['-e', '']);
    await new Promise((resolve) => other.once('exit', resolve));
    fs.writeFileSync(`${out}.lock`, String(other.pid));
    publishFiles(out, files('new'));
    assert.deepEqual(state(), NEW);
    assert.deepEqual(fs.readdirSync(root), CLEAN);
  });
});

describe('publishFiles', () => {
  it('replaces all files and cleans up', () => {
    publishFiles(out, files('new'));
    assert.deepEqual(state(), NEW);
    assert.deepEqual(fs.readdirSync(root), CLEAN);
  });

  for (const nth of [1, 2, 3]) {
    it(`restores everything when replacing file ${nth} fails`, () => {
      assert.throws(() => publishFiles(out, files('new'), failingRename(nth)), /old files restored/);
      assert.deepEqual(state(), OLD);
      assert.deepEqual(fs.readdirSync(root), CLEAN);
    });

    it(`recovers on the next run after a crash at file ${nth}`, () => {
      assert.throws(() => publishFiles(out, files('new'), failingRename(nth, true)), { code: 'RECOVERY_REQUIRED', message: /process killed/ });
      assert.equal(recover(out), true);
      assert.deepEqual(state(), OLD);
      assert.equal(recover(out), false, 'a second recovery has nothing to do');
    });
  }

  it('can repeat a recovery that was itself interrupted', () => {
    assert.throws(() => publishFiles(out, files('new'), failingRename(3, true)));
    let restores = 0;
    const flaky = {
      ...fs,
      renameSync: (from: fs.PathLike, to: fs.PathLike) => {
        if (++restores === 2) throw new Error('injected');
        fs.renameSync(from, to);
      },
    } as typeof fs;
    assert.throws(() => recover(out, flaky), /injected/);
    recover(out);
    assert.deepEqual(state(), OLD);
  });

  it('waits out a short file lock, like a virus scanner causes on Windows', () => {
    let locked = 2;
    const busy = {
      ...fs,
      renameSync: (from: fs.PathLike, to: fs.PathLike) => {
        if (String(from).endsWith(`${SECOND}.new`) && locked-- > 0) {
          throw Object.assign(new Error('locked'), { code: 'EPERM' });
        }
        fs.renameSync(from, to);
      },
    } as typeof fs;
    publishFiles(out, files('new'), busy);
    assert.deepEqual(state(), NEW);
  });

  it('still reports a restore when Windows is slow to empty the staging folder', () => {
    const base = failingRename(2);
    let slow = 0;
    const flaky = {
      ...base,
      rmSync: (target: fs.PathLike, options?: fs.RmOptions) => {
        if (options?.recursive && fs.existsSync(target) && slow++ < 2) {
          throw Object.assign(new Error('directory not empty'), { code: 'ENOTEMPTY' });
        }
        fs.rmSync(target, options);
      },
    } as typeof fs;
    assert.throws(() => publishFiles(out, files('new'), flaky), { code: 'PUBLISH_FAILED' });
    assert.equal(slow, 3, 'the slow folder must have been retried');
    assert.deepEqual(state(), OLD);
  });

  it('removes files that did not exist before the failed publish', () => {
    fs.rmSync(path.join(out, FIRST));
    assert.throws(() => publishFiles(out, files('new'), failingRename(2)));
    assert.deepEqual(Object.keys(state()), [SECOND, LEGACY_FILE]);
  });

  it('touches nothing when staging is cut short', () => {
    const truncated = {
      ...fs,
      writeFileSync: (file: fs.PathOrFileDescriptor, data: string) =>
        fs.writeFileSync(file, String(file).endsWith(`${SECOND}.new`) ? data.slice(0, 3) : data),
    } as typeof fs;
    assert.throws(() => publishFiles(out, files('new'), truncated), /Incomplete write/);
    assert.deepEqual(state(), OLD);
  });
});

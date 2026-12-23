import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { publishFiles, recover } from '../lib/publish.js';

const NAMES = ['a.txt', 'b.txt', 'c.txt'];
const files = (text: string): Map<string, string> => new Map(NAMES.map((name) => [name, `${text} ${name}\n`]));

let root: string;
let out: string;

const state = (): Record<string, string> =>
  Object.fromEntries(fs.readdirSync(out).sort().map((name) => [name, fs.readFileSync(path.join(out, name), 'utf8')]));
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

describe('publishFiles', () => {
  it('replaces all files and cleans up', () => {
    publishFiles(out, files('new'));
    assert.deepEqual(state(), NEW);
    assert.deepEqual(fs.readdirSync(root), ['subscription']);
  });

  for (const nth of [1, 2, 3]) {
    it(`restores everything when replacing file ${nth} fails`, () => {
      assert.throws(() => publishFiles(out, files('new'), failingRename(nth)), /old files restored/);
      assert.deepEqual(state(), OLD);
      assert.deepEqual(fs.readdirSync(root), ['subscription']);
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
        if (String(from).endsWith('b.txt.new') && locked-- > 0) {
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
    fs.rmSync(path.join(out, 'a.txt'));
    assert.throws(() => publishFiles(out, files('new'), failingRename(2)));
    assert.deepEqual(Object.keys(state()), ['b.txt', 'c.txt']);
  });

  it('touches nothing when staging is cut short', () => {
    const truncated = {
      ...fs,
      writeFileSync: (file: fs.PathOrFileDescriptor, data: string) =>
        fs.writeFileSync(file, String(file).endsWith('b.txt.new') ? data.slice(0, 3) : data),
    } as typeof fs;
    assert.throws(() => publishFiles(out, files('new'), truncated), /Incomplete write/);
    assert.deepEqual(state(), OLD);
  });
});

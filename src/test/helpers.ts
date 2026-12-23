import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

export const ROOT = path.resolve(__dirname, '../..');
export const SOURCE = 'adblock-filters-list/adblock-filters-list.txt';
export const APPROVAL = 'adblock-filters-list/approved-removals.json';
/** The first public URL. It must keep working for people who subscribed to it. */
export const LEGACY = '../thai-adblock-list.txt';
export const OUTPUTS = [
  'thai-adblock-list-ublockorigin.txt',
  'thai-adblock-list-adblockplus.txt',
  'thai-adblock-list-adguard.txt',
  'domains.txt',
  LEGACY,
];

export const readText = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

export const rulesOf = (text: string): string[] =>
  text.split(/\r?\n/).filter((line) => line !== '' && !/^[![]/.test(line));

/** Isolated project folder: the real repository files are never written by tests. */
export class Workspace {
  readonly dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thai-adblock-'));

  constructor(source: string | Buffer) {
    fs.mkdirSync(this.path('adblock-filters-list'));
    this.write(SOURCE, source);
  }

  path(relative: string): string {
    return path.join(this.dir, relative);
  }

  write(relative: string, content: string | Buffer): void {
    fs.writeFileSync(this.path(relative), content);
  }

  run(env: Record<string, string> = {}, args: string[] = []): { code: number | null; log: string } {
    // CI sets these for the real list; they must not reach the fixtures.
    const inherited = { ...process.env };
    delete inherited['RULE_BASELINE_FILE'];
    delete inherited['ALLOW_NO_BASELINE'];
    const result = spawnSync(process.execPath, [path.join(ROOT, 'dist/index.js'), ...args], {
      cwd: this.dir,
      encoding: 'utf8',
      env: { ...inherited, ...env },
    });
    return { code: result.status, log: result.stdout + result.stderr };
  }

  /** First generation, when nothing has been published yet. */
  seed(): Record<string, string> {
    const { code, log } = this.run({ ALLOW_NO_BASELINE: '1' });
    if (code !== 0) throw new Error(`Seeding failed:\n${log}`);
    return this.outputs();
  }

  outputs(): Record<string, string> {
    return Object.fromEntries(
      OUTPUTS.map((name) => [name, fs.readFileSync(this.path(`subscription/${name}`), 'utf8')])
    );
  }

  remove(): void {
    fs.rmSync(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

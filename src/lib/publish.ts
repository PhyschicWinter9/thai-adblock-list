import { createHash } from 'node:crypto';
import * as nodeFs from 'node:fs';
import * as path from 'node:path';
import { AdblockGeneratorError } from '../types/index.js';

/** The first public URL, in the project root. People still subscribe to it. */
export const LEGACY_FILE = '../thai-adblock-list.txt';

/** The only files, relative to the output folder, that may ever be written, restored or deleted. */
const AUTHORIZED_OUTPUTS: readonly unknown[] = [
  'thai-adblock-list-ublockorigin.txt',
  'thai-adblock-list-adblockplus.txt',
  'thai-adblock-list-adguard.txt',
  'domains.txt',
  LEGACY_FILE,
];

type FileSystem = Pick<
  typeof nodeFs,
  | 'copyFileSync' | 'existsSync' | 'mkdirSync' | 'readFileSync'
  | 'renameSync' | 'rmSync' | 'writeFileSync' | 'openSync' | 'fsyncSync' | 'closeSync'
>;

interface JournalEntry {
  name: string;
  /** Checksum of the backup, or null when the file did not exist before */
  sha256: string | null;
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const errorCode = (error: unknown): string => (error as NodeJS.ErrnoException).code ?? '';
const sha256 = (data: Buffer): string => createHash('sha256').update(data).digest('hex');
const stagingDir = (outputDir: string): string => `${outputDir}.txn`;
const staged = (staging: string, name: string, suffix: string): string =>
  path.join(staging, `${path.basename(name)}.${suffix}`);

/** Repeat a step that Windows briefly refuses: a scanner holds the file, or deleted files linger in a folder (up to 1.5 s). */
function retry(step: () => void): void {
  for (let attempt = 1; ; attempt++) {
    try {
      return step();
    } catch (error) {
      if (attempt === 6 || !['EACCES', 'EBUSY', 'ENOTEMPTY', 'EPERM'].includes(errorCode(error))) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt * 100);
    }
  }
}

function isRunning(pid: number): boolean {
  if (!(pid > 0)) return true; // Unreadable owner: assume it is active rather than break its work
  try {
    process.kill(pid, 0); // Signal 0 only tests whether the process exists
    return true;
  } catch (error) {
    return errorCode(error) !== 'ESRCH';
  }
}

/** Let one process at a time touch the outputs. A lock left by a dead process is taken over. */
// shortcut: two runs that take over the same dead lock at the same instant could both proceed, use an OS lock if parallel runs become normal
function locked<T>(outputDir: string, fs: FileSystem, step: () => T): T {
  const lock = `${outputDir}.lock`;
  const claim = (): void => retry(() => fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }));
  try {
    claim();
  } catch (error) {
    if (errorCode(error) !== 'EEXIST') throw error;
    const owner = Number(fs.readFileSync(lock, 'utf8'));
    if (owner !== process.pid && isRunning(owner)) {
      throw new AdblockGeneratorError(
        `Another run is publishing. Try again when it is done. If nothing else is running, delete ${lock}.`,
        'BUSY'
      );
    }
    retry(() => fs.rmSync(lock, { force: true }));
    claim();
  }
  try {
    return step();
  } finally {
    try {
      retry(() => fs.rmSync(lock, { force: true }));
    } catch {
      // The next run takes over a lock whose process has ended.
    }
  }
}

function flush(fs: FileSystem, file: string): void {
  const handle = fs.openSync(file, 'r+');
  try {
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
}

function writeDurably(fs: FileSystem, file: string, content: string): void {
  fs.writeFileSync(file, content, 'utf8');
  flush(fs, file);
  if (fs.readFileSync(file, 'utf8') !== content) throw new Error(`Incomplete write: ${file}`);
}

/** Copy a published file aside and return its checksum */
function backUp(fs: FileSystem, target: string, backup: string): string {
  const checksum = sha256(fs.readFileSync(target));
  fs.copyFileSync(target, backup);
  flush(fs, backup);
  if (sha256(fs.readFileSync(backup)) !== checksum) throw new Error(`Incomplete backup: ${backup}`);
  return checksum;
}

/** Read the journal and check everything it refers to, so that a restore is never started on bad data */
function readJournal(staging: string, fs: FileSystem): JournalEntry[] {
  try {
    const entries = JSON.parse(fs.readFileSync(path.join(staging, 'journal.json'), 'utf8')) as JournalEntry[];
    for (const { name, sha256: checksum } of entries) {
      if (!AUTHORIZED_OUTPUTS.includes(name)) throw new Error(`the journal names an unexpected file: ${name}`);
      if (checksum !== null && sha256(fs.readFileSync(staged(staging, name, 'old'))) !== checksum) {
        throw new Error(`the backup of ${name} is damaged`);
      }
    }
    return entries;
  } catch (error) {
    throw new AdblockGeneratorError(
      `An interrupted run cannot be undone safely: ${errorText(error)}. Nothing was changed. ` +
        `Restore the published files from Git, then delete ${staging}.`,
      'RECOVERY_REQUIRED'
    );
  }
}

function undo(outputDir: string, fs: FileSystem): boolean {
  const staging = stagingDir(outputDir);
  const journal = path.join(staging, 'journal.json');
  const interrupted = fs.existsSync(journal);
  if (interrupted) {
    for (const { name, sha256: checksum } of readJournal(staging, fs)) {
      const target = path.join(outputDir, name);
      if (checksum === null) {
        retry(() => fs.rmSync(target, { force: true }));
      } else {
        const restored = staged(staging, name, 'restore');
        retry(() => fs.copyFileSync(staged(staging, name, 'old'), restored));
        retry(() => fs.renameSync(restored, target));
      }
    }
    retry(() => fs.rmSync(journal));
  }
  retry(() => fs.rmSync(staging, { recursive: true, force: true }));
  return interrupted;
}

/**
 * Undo a publish that was interrupted. Safe to repeat: backups are kept until every file is back.
 */
export function recover(outputDir: string, fs: FileSystem = nodeFs): boolean {
  return locked(outputDir, fs, () => undo(outputDir, fs));
}

/**
 * Replace a set of files together, restoring all of them if any step fails.
 *
 * Each rename is atomic, the set is not: a reader can briefly see old and new files side by side,
 * and a killed process leaves that state until the next run calls recover(). Subscribers are not
 * exposed to it, because the workflow publishes all files in a single Git commit.
 */
export function publishFiles(outputDir: string, files: Map<string, string>, fs: FileSystem = nodeFs): void {
  for (const name of files.keys()) {
    if (!AUTHORIZED_OUTPUTS.includes(name)) {
      throw new AdblockGeneratorError(`Not an authorized output file: ${name}`, 'UNAUTHORIZED_OUTPUT');
    }
  }
  locked(outputDir, fs, () => replaceAll(outputDir, files, fs));
}

function replaceAll(outputDir: string, files: Map<string, string>, fs: FileSystem): void {
  const staging = stagingDir(outputDir);
  const journal = path.join(staging, 'journal.json');
  undo(outputDir, fs);

  try {
    fs.mkdirSync(outputDir, { recursive: true });
    fs.mkdirSync(staging);
    const entries: JournalEntry[] = [];
    for (const [name, content] of files) {
      const target = path.join(outputDir, name);
      writeDurably(fs, staged(staging, name, 'new'), content);
      const checksum = fs.existsSync(target) ? backUp(fs, target, staged(staging, name, 'old')) : null;
      entries.push({ name, sha256: checksum });
    }
    // From here on the journal tells undo() what to restore.
    writeDurably(fs, `${journal}.tmp`, JSON.stringify(entries));
    retry(() => fs.renameSync(`${journal}.tmp`, journal));

    for (const { name } of entries) {
      retry(() => fs.renameSync(staged(staging, name, 'new'), path.join(outputDir, name)));
    }
    retry(() => fs.rmSync(journal)); // Commit point: without a journal there is nothing to undo.
  } catch (error) {
    const reason = errorText(error);
    try {
      undo(outputDir, fs);
    } catch (recoveryError) {
      throw new AdblockGeneratorError(
        `Publishing failed (${reason}) and the old files could not all be restored (${errorText(recoveryError)}). ` +
          `Backups are in ${staging}; the next run will try again.`,
        'RECOVERY_REQUIRED',
        recoveryError
      );
    }
    throw new AdblockGeneratorError(`Publishing failed, old files restored: ${reason}`, 'PUBLISH_FAILED');
  }

  try {
    fs.rmSync(staging, { recursive: true, force: true });
  } catch {
    // Already committed; the next run removes the leftover folder.
  }
}

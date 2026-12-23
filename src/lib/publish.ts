import * as nodeFs from 'node:fs';
import * as path from 'node:path';
import { AdblockGeneratorError } from '../types/index.js';

type FileSystem = Pick<
  typeof nodeFs,
  | 'copyFileSync' | 'existsSync' | 'mkdirSync' | 'readFileSync'
  | 'renameSync' | 'rmSync' | 'writeFileSync' | 'openSync' | 'fsyncSync' | 'closeSync'
>;

interface JournalEntry {
  /** Path relative to the output folder; the last part must be unique within one publish */
  name: string;
  existed: boolean;
}

/** Repeat a step that Windows briefly refuses: a scanner holds the file, or deleted files linger in a folder (up to 1.5 s). */
function retry(step: () => void): void {
  for (let attempt = 1; ; attempt++) {
    try {
      return step();
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? '';
      if (attempt === 6 || !['EACCES', 'EBUSY', 'ENOTEMPTY', 'EPERM'].includes(code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt * 100);
    }
  }
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const stagingDir = (outputDir: string): string => `${outputDir}.txn`;
const staged = (staging: string, name: string, suffix: string): string =>
  path.join(staging, `${path.basename(name)}.${suffix}`);

function writeDurably(fs: FileSystem, file: string, content: string): void {
  fs.writeFileSync(file, content, 'utf8');
  const handle = fs.openSync(file, 'r+');
  try {
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
  if (fs.readFileSync(file, 'utf8') !== content) throw new Error(`Incomplete write: ${file}`);
}

/**
 * Undo a publish that was interrupted. Safe to repeat: backups are kept until every file is back.
 */
export function recover(outputDir: string, fs: FileSystem = nodeFs): boolean {
  const staging = stagingDir(outputDir);
  const journal = path.join(staging, 'journal.json');
  const interrupted = fs.existsSync(journal);
  if (interrupted) {
    for (const { name, existed } of JSON.parse(fs.readFileSync(journal, 'utf8')) as JournalEntry[]) {
      const target = path.join(outputDir, name);
      if (existed) {
        const restored = staged(staging, name, 'restore');
        retry(() => fs.copyFileSync(staged(staging, name, 'old'), restored));
        retry(() => fs.renameSync(restored, target));
      } else {
        retry(() => fs.rmSync(target, { force: true }));
      }
    }
    retry(() => fs.rmSync(journal));
  }
  retry(() => fs.rmSync(staging, { recursive: true, force: true }));
  return interrupted;
}

/**
 * Replace a set of files together, restoring all of them if any step fails.
 *
 * Each rename is atomic, the set is not: a reader can briefly see old and new files side by side,
 * and a killed process leaves that state until the next run calls recover(). Subscribers are not
 * exposed to it, because the workflow publishes all files in a single Git commit.
 */
// shortcut: assumes one writer at a time, add a lock file if generation is ever run in parallel
export function publishFiles(outputDir: string, files: Map<string, string>, fs: FileSystem = nodeFs): void {
  const staging = stagingDir(outputDir);
  const journal = path.join(staging, 'journal.json');
  recover(outputDir, fs);

  try {
    fs.mkdirSync(outputDir, { recursive: true });
    fs.mkdirSync(staging);
    const entries: JournalEntry[] = [];
    for (const [name, content] of files) {
      const target = path.join(outputDir, name);
      const existed = fs.existsSync(target);
      writeDurably(fs, staged(staging, name, 'new'), content);
      if (existed) fs.copyFileSync(target, staged(staging, name, 'old'));
      entries.push({ name, existed });
    }
    // From here on the journal tells recover() what to undo.
    writeDurably(fs, `${journal}.tmp`, JSON.stringify(entries));
    retry(() => fs.renameSync(`${journal}.tmp`, journal));

    for (const { name } of entries) {
      retry(() => fs.renameSync(staged(staging, name, 'new'), path.join(outputDir, name)));
    }
    retry(() => fs.rmSync(journal)); // Commit point: without a journal there is nothing to undo.
  } catch (error) {
    const reason = errorText(error);
    try {
      recover(outputDir, fs);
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

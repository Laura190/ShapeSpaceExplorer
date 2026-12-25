/**
 * Checks every bundle file against the sha256 its manifest lists (ticket R3): a {@link DataSource}
 * that wraps another, so a damaged file (a copy or sync that stopped half-way, a disk error) is
 * reported by name instead of being drawn or averaged as if it were right.
 *
 * @remarks
 * **When the check runs: once per file, at its first read** (decision of 2026-12-25, A, week 8; the
 * timings are in `briefs/week-08/A-engineering-log.md` and the plan's R3 row).
 * - A whole-file read (`readFile`) hashes the bytes it read. Nothing else is read.
 * - The first range read of a file (`readRange`: outline slots and chunks) reads the **whole** file,
 *   hashes it and returns the range from those bytes. Later ranges are read as usual. On Experiment 3
 *   an outline chunk is 4 MiB, so the first shape drawn from a chunk reads 4 MiB instead of 4 KiB once;
 *   the all-shape average reads whole chunks anyway.
 * - A file that passed is not hashed again while the bundle stays open. One that failed fails every
 *   later read with the same message. A read that failed for another reason (the file could not be
 *   read) is not remembered, so it is tried again.
 * - `manifest.json` itself has no hash (BUNDLE_FORMAT §4.1), nor does any path the manifest does not
 *   list: those are read unchecked.
 * - A file that doesn't match may belong to a **newer bundle**, not a damaged one: converting again
 *   into the same folder while it is open swaps every file (C's review of #123), and a folder opened
 *   with the directory picker or dropped reads the new files under the old paths. So before calling a
 *   file damaged, `manifest.json` is read again: if it now lists another hash for the file, or can't be
 *   read, the error is {@link BundleChangedError} ("open the folder again"), not {@link ChecksumError}.
 * - Hashing needs `crypto.subtle`, which browsers give only to secure contexts (`https:` and
 *   `localhost`, where the viewer runs). Without it nothing is checked.
 *
 * Checking every read instead would hash each 4 KiB slot read against the whole file's hash, which
 * cannot work, or re-hash 4 MiB per slot; checking only at open would read all 148 MB of
 * Experiment 3's outlines before anything is shown.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-25 (ticket R3).
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (C's review of #123): a
 * file of a bundle converted again since it was opened is {@link BundleChangedError}, not damaged.
 */
import { BundleError } from './bundle';
import { OPEN_AGAIN } from './errors';
import { abortable } from './local-folder';
import { manifestFiles } from './folder-check';
import type { DataSource } from './source';

/** A file that does not match its sha256 in the manifest. */
export class ChecksumError extends BundleError {
  override name = 'ChecksumError';

  /** @param path - The file, relative to the bundle root. */
  constructor(readonly path: string) {
    super(
      `${path} is damaged: its contents do not match the checksum in manifest.json. ` +
        'Copy the bundle again from where it came from, or convert it again with sse-convert.',
    );
  }
}

/** A file that changed because the whole bundle did: it was converted again after it was opened. */
export class BundleChangedError extends BundleError {
  override name = 'BundleChangedError';

  /** @param path - The file, relative to the bundle root. */
  constructor(readonly path: string) {
    super(`${path} has changed since the bundle was opened: it was probably converted again. ${OPEN_AGAIN}`);
  }
}

/** Counts of what a {@link CheckedSource} has hashed, for the performance script and tests. */
export interface ChecksumStats {
  /** Files that matched. */
  files: number;
  /** Bytes hashed. */
  bytes: number;
  /** Time spent hashing (not reading), in milliseconds. */
  hashMs: number;
}

/** A {@link DataSource} that checks each file's sha256 at its first read. Built with {@link checkedSource}. */
export class CheckedSource implements DataSource {
  readonly stats: ChecksumStats = { files: 0, bytes: 0, hashMs: 0 };
  /** Files that matched, and the check of each file being read now (resolving to its bytes). */
  private readonly passed = new Set<string>();
  private readonly running = new Map<string, Promise<ArrayBuffer>>();
  /** Files that did not match: every later read fails the same way. */
  private readonly failed = new Map<string, ChecksumError | BundleChangedError>();

  /**
   * @param inner - The source to read.
   * @param hashes - Each listed file's sha256, lowercase hex, by path.
   * @param digest - SHA-256 of some bytes, as lowercase hex; tests replace it.
   */
  constructor(
    readonly inner: DataSource,
    private readonly hashes: ReadonlyMap<string, string>,
    private readonly digest: (bytes: ArrayBuffer) => Promise<string> = sha256Hex,
  ) {}

  get name(): string {
    return this.inner.name;
  }

  get kind(): DataSource['kind'] {
    return this.inner.kind;
  }

  size(path: string, signal?: AbortSignal): Promise<number> {
    return this.inner.size(path, signal);
  }

  async readFile(path: string, signal?: AbortSignal): Promise<ArrayBuffer> {
    if (!this.needsCheck(path)) return this.inner.readFile(path, signal);
    return this.check(path, signal);
  }

  async readRange(path: string, start: number, end: number, signal?: AbortSignal): Promise<ArrayBuffer> {
    if (!this.needsCheck(path)) return this.inner.readRange(path, start, end, signal);
    // Check the range first, as the inner source would, so a bad range is a RangeError, not a whole read.
    const size = await this.inner.size(path, signal);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || end > size) {
      throw new RangeError(`Range [${start}, ${end}) is outside "${path}" (${size} bytes)`);
    }
    const whole = await this.check(path, signal);
    return whole.slice(start, end);
  }

  /** Whether a read of `path` must check it first (it is listed, and has not passed yet). */
  private needsCheck(path: string): boolean {
    const failed = this.failed.get(path);
    if (failed !== undefined) throw failed;
    return this.hashes.has(path) && !this.passed.has(path);
  }

  /**
   * Reads a whole file and checks its hash; concurrent callers share one read.
   *
   * @param path - The file.
   * @param signal - Cancels this caller's wait (the shared read goes on for the others).
   * @returns The file's bytes.
   * @throws {@link ChecksumError} if they do not match.
   */
  private check(path: string, signal?: AbortSignal): Promise<ArrayBuffer> {
    signal?.throwIfAborted();
    let running = this.running.get(path);
    if (running === undefined) {
      running = this.readAndHash(path).finally(() => this.running.delete(path));
      // Not a signal of one caller: another may be waiting for the same file.
      running.catch(() => undefined);
      this.running.set(path, running);
    }
    return abortable(running, signal);
  }

  private async readAndHash(path: string): Promise<ArrayBuffer> {
    const bytes = await this.inner.readFile(path);
    const started = performance.now();
    const hash = await this.digest(bytes);
    this.stats.hashMs += performance.now() - started;
    if (hash !== this.hashes.get(path)) {
      const error = (await this.manifestChanged(path)) ? new BundleChangedError(path) : new ChecksumError(path);
      this.failed.set(path, error);
      throw error;
    }
    this.passed.add(path);
    this.stats.files += 1;
    this.stats.bytes += bytes.byteLength;
    return bytes;
  }

  /**
   * Whether `manifest.json` no longer lists the hash it listed when the bundle was opened (see the
   * file's notes).
   *
   * @param path - The file that didn't match.
   * @returns `true` if the manifest gives it another hash, or can't be read or parsed now (the folder is
   * being swapped, or is gone); `false` if it still gives the same hash (so the file is damaged).
   */
  private async manifestChanged(path: string): Promise<boolean> {
    try {
      const manifest: unknown = JSON.parse(new TextDecoder().decode(await this.inner.readFile('manifest.json')));
      const listed = manifestFiles(manifest).find((f) => f.path === path);
      return listed?.sha256.toLowerCase() !== this.hashes.get(path);
    } catch {
      return true;
    }
  }
}

/**
 * Wraps a bundle's source so each file is checked against its manifest's sha256 at its first read.
 *
 * @remarks
 * Reads `manifest.json` for the hashes. If there is none, or it can't be parsed, nothing is checked:
 * reading the points then reports the manifest's problem in its own words. Without `crypto.subtle`
 * (not a secure context) the source is returned as it is.
 *
 * @param source - The bundle.
 * @param signal - Cancels the manifest's read.
 * @returns The checking source, or `source` itself when nothing can be checked.
 */
export async function checkedSource(source: DataSource, signal?: AbortSignal): Promise<DataSource> {
  if (globalThis.crypto?.subtle === undefined) return source;
  let manifest: unknown;
  try {
    manifest = JSON.parse(new TextDecoder().decode(await source.readFile('manifest.json', signal)));
  } catch (error) {
    if (signal?.aborted) throw error;
    return source;
  }
  const hashes = new Map<string, string>();
  for (const f of manifestFiles(manifest)) hashes.set(f.path, f.sha256.toLowerCase());
  return new CheckedSource(source, hashes);
}

/**
 * Hashes bytes with SHA-256.
 *
 * @param data - The bytes.
 * @returns The hash as 64 lowercase hex digits.
 */
async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  let hex = '';
  for (const b of digest) hex += b.toString(16).padStart(2, '0');
  return hex;
}

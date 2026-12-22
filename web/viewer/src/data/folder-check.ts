/**
 * The checks the L1 check page runs on an opened folder: list it, compare it with its
 * `manifest.json` if it has one, and time reading one file (ticket L1).
 *
 * Kept apart from the page so it can be unit-tested, and so E1 can reuse {@link manifestFiles}.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket L1).
 */
import { findBundleRoot, subfolder, type FileEntry, type LocalFolder } from './local-folder';

/** The size of one full outline chunk: 1,024 shapes × 512 points × 2 × 4 bytes (BUNDLE_FORMAT §6). */
export const CHUNK_BYTES = 4 * 1024 * 1024;

/** A file reference in a bundle manifest (BUNDLE_FORMAT §4.1). */
export interface ManifestFile {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
}

/** What {@link checkFolder} found. Times are in milliseconds. */
export interface FolderCheckResult {
  /** The folder's name. */
  folder: string;
  /** How it was opened. */
  method: LocalFolder['method'];
  /** Number of files listed. */
  files: number;
  /** Their total size in bytes. */
  totalBytes: number;
  /** Time to list the folder. */
  listMs: number;
  /**
   * Where the bundle was found: `''` at the top of the folder, a subfolder's name (the other results
   * are then for that subfolder), or `null` for no bundle.
   */
  bundleRoot: string | null;
  /** Subfolders directly below with a `manifest.json`; more than one means no bundle was chosen. */
  bundleCandidates: string[];
  /** The manifest comparison, or `null` if the folder has no `manifest.json`. */
  manifest: ManifestCheck | null;
  /** The timed read, or `null` if the folder has no non-empty file. */
  read: ReadCheck | null;
}

/** How the folder compares with its manifest. */
export interface ManifestCheck {
  /** Files the manifest lists. */
  listed: number;
  /** Listed files missing from the folder. */
  missing: string[];
  /** Listed files whose size differs from the manifest's `bytes`. */
  wrongSize: string[];
}

/** One timed read. */
export interface ReadCheck {
  /** The file read. */
  path: string;
  /** Bytes read by `readRange` (up to {@link CHUNK_BYTES}). */
  bytes: number;
  /** Time for `readRange(path, 0, bytes)`. */
  readMs: number;
  /**
   * Whether the whole file's sha256 matches the manifest, or `null` if not checked. For a file of up to
   * {@link CHUNK_BYTES} the bytes hashed are those `readRange` returned.
   */
  sha256Matches: boolean | null;
}

/**
 * Finds every file reference in a manifest: any object with a string `path`, a number `bytes` and a
 * string `sha256`, at any depth. The manifest itself is not listed (it is not hashed).
 *
 * @param manifest - The parsed `manifest.json`.
 * @returns The references, in the order they appear.
 */
export function manifestFiles(manifest: unknown): ManifestFile[] {
  const found: ManifestFile[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
    } else if (typeof node === 'object' && node !== null) {
      const record = node as Record<string, unknown>;
      const { path, bytes, sha256 } = record;
      if (typeof path === 'string' && typeof bytes === 'number' && typeof sha256 === 'string') {
        found.push({ path, bytes, sha256 });
      }
      Object.values(record).forEach(visit);
    }
  };
  visit(manifest);
  return found;
}

/**
 * Compares a folder listing with the files its manifest lists.
 *
 * @param listing - The folder's files, from {@link LocalFolder.listFiles}.
 * @param expected - The manifest's file references.
 * @returns The files missing and the files with the wrong size.
 */
export function compareWithManifest(listing: readonly FileEntry[], expected: readonly ManifestFile[]): ManifestCheck {
  const sizes = new Map(listing.map((f) => [f.path, f.size]));
  const missing: string[] = [];
  const wrongSize: string[] = [];
  for (const file of expected) {
    const size = sizes.get(file.path);
    if (size === undefined) missing.push(file.path);
    else if (size !== file.bytes) wrongSize.push(file.path);
  }
  return { listed: expected.length, missing, wrongSize };
}

/**
 * Lists a folder, compares it with its manifest if there is one, and times one read.
 *
 * @remarks
 * The bundle is looked for with {@link findBundleRoot}: at the top of the folder, or in the one
 * subfolder below it that has a `manifest.json`.
 *
 * The file read is the first outline chunk (`shapes/…f32`) if the manifest lists one, otherwise the
 * largest file. It reads at most {@link CHUNK_BYTES} with `readRange`, and checks the sha256 of those
 * bytes when they are the whole file. A larger manifest file of up to 64 MiB is then read whole for
 * the check. Hashing needs a secure context: `https:` or `localhost`.
 *
 * @param opened - The opened folder.
 * @param now - Clock in milliseconds; tests pass a fake.
 * @returns What was found.
 * @throws If `manifest.json` is not valid JSON.
 */
export async function checkFolder(
  opened: LocalFolder,
  now: () => number = () => performance.now(),
): Promise<FolderCheckResult> {
  const listStart = now();
  const fullListing = await opened.listFiles();
  const listMs = now() - listStart;

  const { root: bundleRoot, candidates: bundleCandidates } = findBundleRoot(fullListing);
  const folder = bundleRoot === null || bundleRoot === '' ? opened : subfolder(opened, bundleRoot);
  const listing = folder === opened ? fullListing : await folder.listFiles();

  let manifest: ManifestCheck | null = null;
  let expected: ManifestFile[] = [];
  if (listing.some((f) => f.path === 'manifest.json')) {
    const text = new TextDecoder().decode(await folder.readFile('manifest.json'));
    expected = manifestFiles(JSON.parse(text));
    manifest = compareWithManifest(listing, expected);
  }

  const present = new Set(listing.map((f) => f.path));
  const chunk = expected.find((f) => /^shapes\/.*\.f32$/.test(f.path) && present.has(f.path));
  const largest = listing.reduce<FileEntry | undefined>(
    (best, f) => (f.size > (best?.size ?? 0) ? f : best),
    undefined,
  );
  const target = chunk !== undefined ? listing.find((f) => f.path === chunk.path) : largest;

  let read: ReadCheck | null = null;
  if (target !== undefined && target.size > 0) {
    const bytes = Math.min(target.size, CHUNK_BYTES);
    const readStart = now();
    const range = await folder.readRange(target.path, 0, bytes);
    const readMs = now() - readStart;
    const ref = expected.find((f) => f.path === target.path);
    let sha256Matches: boolean | null = null;
    if (ref !== undefined && target.size <= 64 * 1024 * 1024 && globalThis.crypto?.subtle !== undefined) {
      const whole = bytes === target.size ? range : await folder.readFile(target.path);
      sha256Matches = (await sha256Hex(whole)) === ref.sha256.toLowerCase();
    }
    read = { path: target.path, bytes, readMs, sha256Matches };
  }

  return {
    folder: opened.name,
    method: opened.method,
    files: listing.length,
    totalBytes: listing.reduce((sum, f) => sum + f.size, 0),
    listMs,
    bundleRoot,
    bundleCandidates,
    manifest,
    read,
  };
}

/**
 * Hashes bytes with SHA-256.
 *
 * @param data - The bytes.
 * @returns The hash as 64 lowercase hex digits.
 */
export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

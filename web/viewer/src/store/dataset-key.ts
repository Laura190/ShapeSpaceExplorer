/**
 * The dataset key (ticket U1): a short code that tells one bundle's dataset from another's, for the
 * URL hash (`b=`) and the recently-opened-folders list, without putting the dataset's id in a URL.
 *
 * The first 8 hex digits of SHA-256 of `id + "\n" + revision`. Where `crypto.subtle` is missing (it
 * needs a secure context: a page opened from `file://` in some browsers), a 32-bit FNV-1a of the same
 * text, prefixed `f` so the two kinds never match by accident. The key only tells bundles apart; it hides
 * nothing secret (A's review of the store note, point e).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
 */

/** The text the key is made from. */
const keyText = (id: string, revision: string): string => `${id}\n${revision}`;

/**
 * The dataset key.
 *
 * @param id - `manifest.dataset.id`.
 * @param revision - `manifest.dataset.revision`.
 * @param subtle - The crypto implementation, or `null` where there is none (tests pass `null` to force
 *   the fallback).
 * @returns 8 lowercase hex digits (SHA-256), or `f` and 8 hex digits (FNV-1a fallback).
 */
export async function datasetKey(id: string, revision: string, subtle: SubtleCrypto | null = (globalThis.crypto as Crypto | undefined)?.subtle ?? null): Promise<string> {
  const bytes = new TextEncoder().encode(keyText(id, revision));
  if (subtle !== null) {
    try {
      const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
      return Array.from(digest.subarray(0, 4), (b) => b.toString(16).padStart(2, '0')).join('');
    } catch {
      // Some browsers expose `subtle` but refuse it outside a secure context: fall through.
    }
  }
  return `f${fnv1a(bytes).toString(16).padStart(8, '0')}`;
}

/** 32-bit FNV-1a. */
export function fnv1a(bytes: Uint8Array): number {
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

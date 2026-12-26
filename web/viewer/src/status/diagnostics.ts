/**
 * Read-only figures for the Experiment 3 performance script (`scripts/perf.mjs`, week 8), on
 * `window.sseViewer`: what the sha256 check has hashed (R3) and the outline cache's bytes against its
 * budget (plan §8's memory line). Reading them changes nothing, and nothing in the app reads them.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-25 (week 8, performance pass).
 */
import { CheckedSource, type ChecksumStats } from '../data/checked-source';
import { engine } from '../store/engine';
import { ready } from '../store/store';

/** What `window.sseViewer` gives. */
export interface Diagnostics {
  /** What the open bundle's sha256 check has hashed, or `null` (no bundle, or nothing is checked). */
  checksums(): ChecksumStats | null;
  /** The outline cache's bytes kept now and its budget, or `null` (no engine yet). */
  outlineCache(): { bytes: number; budgetBytes: number; outlines: number; slotReads: number; chunkReads: number; bytesRead: number } | null;
}

/** Puts {@link Diagnostics} on `window.sseViewer`. */
export function exposeDiagnostics(win: Window & { sseViewer?: Diagnostics } = window): void {
  win.sseViewer = {
    checksums() {
      const source = ready.peek()?.source;
      return source instanceof CheckedSource ? { ...source.stats } : null;
    },
    outlineCache() {
      const outlines = engine.peek()?.outlines;
      if (outlines === undefined) return null;
      const { slotReads, chunkReads, bytesRead } = outlines.stats;
      return { bytes: outlines.bytes, budgetBytes: outlines.budgetBytes, outlines: outlines.size, slotReads, chunkReads, bytesRead };
    },
  };
}

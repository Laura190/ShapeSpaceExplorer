// Types for make-test-bundle.mjs, so TypeScript tests (Vitest, Playwright) can import it.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (brief A week 2).

export interface TestBundleOptions {
  /** Number of shapes N (default 50). */
  points?: number;
  /** Number of stacks, labelled 1..S, each a contiguous run of shapes (default min(5, N)). */
  stacks?: number;
  /** Score dimensions D (default 5). */
  dims?: number;
  /** PRNG seed (default 1). The same options always give the same bytes. */
  seed?: number;
  /** Also write the shapes layer (outline chunks, Hilbert order) and points/chunk, points/slot. */
  shapes?: boolean;
  /** Shapes per chunk (default 1,024: one full chunk is 4 MiB). */
  chunkSize?: number;
  /** Write a deliberately broken bundle: wrong `bytes` for score.f64, or format_version 2. */
  broken?: 'bytes' | 'version' | null;
  /** Replace `outDir` if it already holds a bundle (refuses any folder without manifest.json). */
  force?: boolean;
}

export interface FileEntry {
  path: string;
  dtype: 'f64' | 'f32' | 'u32' | 'u16';
  shape: number[];
  bytes: number;
  sha256: string;
}

export interface ChunkEntry {
  id: number;
  count: number;
  bbox: [number, number, number, number];
  outlines: FileEntry;
  index: FileEntry;
}

export interface TestManifest {
  format: 'sse-bundle';
  format_version: number;
  dataset: { id: string; revision: string; title: string; licence: string; description: string };
  created: string;
  converter: { name: string; version: string; options: Record<string, unknown>; source_files: [] };
  counts: { shapes: number; stacks: number; chunks?: number };
  layers: {
    points: { score_dims: number; files: Record<string, FileEntry> };
    shapes?: {
      points_per_outline: number;
      chunk_size: number;
      ordering: { curve: 'hilbert'; bits: number; axes: [number, number] };
      chunks: ChunkEntry[];
    };
  };
}

export const GENERATOR_VERSION: string;
export const POINTS_PER_OUTLINE: number;
export const HILBERT_BITS: number;
export function hilbertIndex(x: number, y: number, bits: number): number;
export function hilbertOrder(score: Float64Array, n: number, dims: number, bits?: number): number[];
export function makeTestBundle(outDir: string, options?: TestBundleOptions): Promise<TestManifest>;

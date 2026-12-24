/**
 * The bundle's scalar shape features (ticket U5; BUNDLE_FORMAT §8): what the manifest lists, and one
 * column read on demand. No DOM.
 *
 * The viewer never hard-codes feature names: every item of `layers.features.items` with a well-formed
 * `f32` file of N values is offered.
 *
 * Columns are viewed as `Float32Array` in the machine's byte order. BUNDLE_FORMAT writes little-endian,
 * and every browser the viewer supports is little-endian, as `outline-cache.ts` also assumes.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U5).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A, after C's review of #113:
 * the byte order is stated, and a column's NaN count is checked against the manifest's `missing`.
 */
import { BundleError, readArray, type ArrayFile, type Manifest } from '../data/bundle';
import type { DataSource } from '../data/source';

/** One feature, as the manifest describes it. */
export interface FeatureItem {
  /** The MATLAB field name (`features/<name>.f32`). */
  name: string;
  /** `area`, `length`, `angle`, `ratio`, `count`, or another a later converter writes. */
  kind: string;
  /** `px^2`, `px`, `deg` or `""`. */
  unit: string;
  /** The value wraps around after this much (Orientation: 180), or `null`. */
  period: number | null;
  /** Smallest and largest value, ignoring NaN; `null` if every value is missing. */
  min: number | null;
  max: number | null;
  /** Number of NaN values, as the converter counted them. */
  missing: number;
  file: ArrayFile;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const numberOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * The features a bundle offers, in the manifest's order. Items that are not usable (no name, no
 * `f32` file of `counts.shapes` values) are left out.
 *
 * @param manifest - The bundle's manifest.
 * @returns The usable items.
 */
export function featureItems(manifest: Manifest): FeatureItem[] {
  const layer = manifest.layers.features;
  if (!isObject(layer) || !Array.isArray(layer.items)) return [];
  const n = manifest.counts.shapes;
  return layer.items.flatMap((item): FeatureItem[] => {
    if (!isObject(item) || typeof item.name !== 'string' || item.name === '' || !isObject(item.file)) return [];
    const file = item.file as unknown as ArrayFile;
    if (file.dtype !== 'f32' || !Array.isArray(file.shape) || file.shape.length !== 1 || file.shape[0] !== n || typeof file.path !== 'string') return [];
    const period = numberOrNull(item.period);
    return [
      {
        name: item.name,
        kind: typeof item.kind === 'string' ? item.kind : '',
        unit: typeof item.unit === 'string' ? item.unit : '',
        period: period !== null && period > 0 ? period : null,
        min: numberOrNull(item.min),
        max: numberOrNull(item.max),
        missing: typeof item.missing === 'number' ? item.missing : 0,
        file,
      },
    ];
  });
}

/**
 * Reads one feature column whole (4N bytes: 151 kB for Experiment 3).
 *
 * @param source - The bundle.
 * @param item - The feature, from {@link featureItems}.
 * @param signal - Cancels the read.
 * @returns N values, Float32 as stored; NaN means missing.
 * @throws {@link BundleError} if the file is missing, its size is wrong, or it holds a different
 * number of NaN values than the manifest's `missing`.
 */
export async function readFeatureColumn(source: DataSource, item: FeatureItem, signal?: AbortSignal): Promise<Float32Array> {
  const bytes = await readArray(source, item.file, signal);
  if (bytes.byteLength !== item.file.shape[0] * 4) {
    throw new BundleError(`${item.file.path} holds ${bytes.byteLength} bytes, not ${item.file.shape[0] * 4}.`);
  }
  const values = new Float32Array(bytes);
  let nan = 0;
  for (const v of values) if (Number.isNaN(v)) nan++;
  if (nan !== item.missing) {
    throw new BundleError(`${item.file.path} has ${nan} missing values, but the manifest says ${item.missing}: the file is not the one the manifest describes.`);
  }
  return values;
}

/**
 * How a unit is written in the legend.
 *
 * @param unit - The manifest's unit.
 * @returns `px²`, `px`, `°`, or `''`.
 */
export function unitLabel(unit: string): string {
  if (unit === 'px^2') return 'px²';
  if (unit === 'deg') return '°';
  return unit;
}

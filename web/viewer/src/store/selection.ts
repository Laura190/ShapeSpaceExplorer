/**
 * The shared selection (ticket U1, store design note §2 and A's review).
 *
 * - A {@link Selection} is an immutable value: sorted, unique `Uint32Array` indices. Every view gets
 *   the same array by reference, so a change is O(1) whatever its size. Never write to it: make a new
 *   one with {@link makeSelection}.
 * - The indices are **sorted on purpose**: the store's averages then add shapes in index order, which
 *   is deterministic and only about 1e-16 from MATLAB's order. E7's golden sets go through E5
 *   directly, in MATLAB's order. Don't "fix" this (A's review, point g).
 * - `version` comes from one counter for the page's lifetime, so a view memoised on one bundle's
 *   version can never match another bundle's (point c).
 * - Only the wrapper is frozen: `Object.freeze` throws on a non-empty typed array. In development, a
 *   checksum of the indices is checked on the next selection, to catch a view writing to them (point b).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
 * Updated 2026-12-26 by Claude (Opus 5.5, claude-opus-5-5), working as A (B's review of #130): what `'brush'` means.
 */

/**
 * Where a selection came from. `'brush'` is the Explorer's rectangle (MATLAB's data brush selects a
 * rectangle), not regl-scatterplot's `lassoType: 'brush'`, which paints a stroke. A plain click on the
 * plot is stored with the current tool's origin, because the plot's select event doesn't tell a click
 * from a drag.
 */
export type SelectionOrigin = 'none' | 'lasso' | 'brush' | 'slicer' | 'track' | 'list';

/** One selection. Never mutate it, nor its `indices`. */
export interface Selection {
  /** Selected shapes, 0-based, ascending, no repeats. */
  readonly indices: Uint32Array;
  readonly origin: SelectionOrigin;
  /** Unique for the page's lifetime; increases with each selection made. */
  readonly version: number;
}

let counter = 0;

/**
 * A new selection.
 *
 * @param indices - Selected shapes, 0-based. Taken over, not copied, when already sorted and unique (a
 * `Uint32Array`); otherwise sorted and de-duplicated into a new array.
 * @param origin - Where it came from.
 * @param shapes - Shapes in the bundle, to check the indices against.
 * @returns The selection, with a fresh version.
 * @throws `RangeError` if an index is not a shape of the bundle.
 */
export function makeSelection(indices: ArrayLike<number>, origin: SelectionOrigin, shapes: number): Selection {
  let sorted: Uint32Array;
  if (indices instanceof Uint32Array && isStrictlyAscending(indices)) sorted = indices;
  else {
    const copy = Uint32Array.from(indices).sort();
    let n = 0;
    for (let k = 0; k < copy.length; k++) if (k === 0 || copy[k] !== copy[k - 1]) copy[n++] = copy[k];
    sorted = n === copy.length ? copy : copy.slice(0, n);
  }
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    if (!Number.isInteger(i) || i < 0 || i >= shapes) throw new RangeError(`Shape ${i} is not in the bundle, which has shapes 0 to ${shapes - 1}`);
  }
  return Object.freeze({ indices: sorted, origin, version: ++counter });
}

/** The empty selection (a fresh version each time). */
export const emptySelection = (): Selection => Object.freeze({ indices: new Uint32Array(0), origin: 'none' as const, version: ++counter });

/**
 * The selected shapes that are visible: `indices` filtered by the mask, still sorted. With no mask
 * (no filter), the selection's own array, not a copy.
 *
 * @param selection - The selection.
 * @param visible - 1 for each shown shape, or `null` when nothing is filtered.
 * @returns The visible selected shapes.
 */
export function visibleIndices(selection: Selection, visible: Uint8Array | null): Uint32Array {
  if (visible === null) return selection.indices;
  const { indices } = selection;
  let n = 0;
  for (let k = 0; k < indices.length; k++) if (visible[indices[k]] === 1) n++;
  if (n === indices.length) return indices;
  const out = new Uint32Array(n);
  n = 0;
  for (let k = 0; k < indices.length; k++) if (visible[indices[k]] === 1) out[n++] = indices[k];
  return out;
}

/**
 * A membership mask: 1 for each selected shape.
 *
 * @param selection - The selection.
 * @param shapes - Shapes in the bundle.
 * @returns A new mask of `shapes` bytes.
 */
export function selectionMask(selection: Selection, shapes: number): Uint8Array {
  const mask = new Uint8Array(shapes);
  for (const i of selection.indices) mask[i] = 1;
  return mask;
}

/**
 * A cheap checksum of the indices, to catch a view writing to a selection (development only).
 *
 * @param indices - The indices.
 * @returns A 32-bit value.
 */
export function checksum(indices: Uint32Array): number {
  let h = indices.length >>> 0;
  for (let k = 0; k < indices.length; k++) h = (Math.imul(h, 31) + indices[k]) >>> 0;
  return h;
}

function isStrictlyAscending(a: Uint32Array): boolean {
  for (let k = 1; k < a.length; k++) if (a[k] <= a[k - 1]) return false;
  return true;
}

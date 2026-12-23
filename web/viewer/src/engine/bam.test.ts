/**
 * E4's "done when": BAM and `shapemean` against the numpy reference to 1e-12 (Float64), and against
 * MATLAB's golden averages within plan §7.2's gate (1e-5 relative; Float32 outlines, as the bundle
 * stores them).
 *
 * @remarks
 * - **Always run (no data):** a synthetic shape rotated and cyclically shifted by known amounts; an
 *   exact tie; the empty selection; the accumulator's interleaved input and merging.
 * - **Committed fixture** `web/fixtures/bam-exp1/` (made by `web/converter/scripts/bam_reference.py
 *   --fixture`, so CI runs these): the reference's Float64 vectors for golden set `first_50`, a
 *   near-tie set (the five shapes of set `all` closest to a different shift) and the empty set; and
 *   the bundle's Float32 outlines for golden sets `first_50`, `stack_1` and `random_500_seed_42`.
 * - **With `SSE_EXAMPLE_DATA`:** all five golden sets from the Experiment 1 bundle.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E4).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { applyAlignment, bam, bamFields, OUTLINE_POINTS, shapemean, ShapeMeanAccumulator } from './bam';
import type { ComplexArray } from './complex';

const FIXTURES = join(import.meta.dirname, '..', '..', '..', 'fixtures');
const DATA = process.env.SSE_EXAMPLE_DATA;
const BUNDLE = DATA === undefined ? '' : join(DATA, 'bundles', 'exp1');
const GOLDEN = DATA === undefined ? '' : join(DATA, 'golden', 'golden_exp1.json');
const haveData = DATA !== undefined && existsSync(join(BUNDLE, 'manifest.json')) && existsSync(GOLDEN);
/** Plan §7.2: averages within 1e-5 relative to the largest |value|. */
const GATE = 1e-5;
const n = OUTLINE_POINTS;

interface Vector {
  name: string;
  reference: number;
  indices: number[];
  shifts: number[];
  angles: number[];
  mean: { re: number[]; im: number[] };
}
interface Meta {
  points: number;
  f64_shapes: number[];
  f32_shapes: number[];
  f32_gate_sets: string[];
  vectors: Vector[];
}
interface GoldenSet {
  name: string;
  indices: number[];
  reference_index: number;
  mean: { re: number[]; im: number[] };
}

/** Outlines stored as interleaved (re, im), by shape index. */
function outlines(bytes: Buffer, view: (buffer: ArrayBuffer) => ArrayLike<number>, shapes: number[]): Map<number, ComplexArray> {
  const values = view(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const out = new Map<number, ComplexArray>();
  shapes.forEach((shape, k) => {
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      re[j] = values[(k * n + j) * 2];
      im[j] = values[(k * n + j) * 2 + 1];
    }
    out.set(shape, { re, im });
  });
  return out;
}

/** max|a − b| / max|b|. */
function relativeError(a: ComplexArray, b: { re: ArrayLike<number>; im: ArrayLike<number> }): number {
  let diff = 0;
  let scale = 0;
  for (let k = 0; k < b.re.length; k++) {
    diff = Math.max(diff, Math.hypot(a.re[k] - b.re[k], a.im[k] - b.im[k]));
    scale = Math.max(scale, Math.hypot(b.re[k], b.im[k]));
  }
  return diff / scale;
}

/** A smooth closed outline (no data needed). */
function synthetic(): ComplexArray {
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const t = (2 * Math.PI * j) / n;
    const r = 1 + 0.3 * Math.cos(3 * t) + 0.1 * Math.sin(5 * t + 1);
    re[j] = r * Math.cos(t);
    im[j] = r * Math.sin(t);
  }
  return { re, im };
}

/** `e^(iθ)·v`, cycled so that element j is `v[(j − k) mod n]`. */
function rotateAndShift(v: ComplexArray, theta: number, k: number): ComplexArray {
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const s = (((j - k) % n) + n) % n;
    re[j] = Math.cos(theta) * v.re[s] - Math.sin(theta) * v.im[s];
    im[j] = Math.sin(theta) * v.re[s] + Math.cos(theta) * v.im[s];
  }
  return { re, im };
}

describe('BAM without data', () => {
  const v = synthetic();
  const fv = bamFields(v);

  it.each([
    [0, 0],
    [37, 0.7],
    [400, -2],
    [1, 3],
  ])('finds a shift of %i points and a rotation of %f rad, as MATLAB numbers them', (k, theta) => {
    const u = rotateAndShift(v, theta, k);
    const fu = bamFields(u);
    const a = bam(fu.sum, fv.sum, fu.fftConj, fv.fftFlip);
    // BAM correlates with flipud(v), so MATLAB's R is one less than the shift, and the aligned shape is
    // the reference moved by one point: aligned[j] = v[j − 1]. The golden averages include this.
    expect(a.shift).toBe((k - 1 + n) % n);
    expect(Math.cos(a.phi + theta)).toBeCloseTo(1, 12);
    expect(a.distance).toBeLessThan(1e-6);
    const aligned = applyAlignment(u, a);
    for (let j = 0; j < n; j++) {
      const q = (j - 1 + n) % n;
      expect(Math.hypot(aligned.re[j] - v.re[q], aligned.im[j] - v.im[q])).toBeLessThan(1e-12);
    }
  });

  it('takes the first index on an exact tie, as MATLAB max does', () => {
    // An outline with period n/2 correlates equally at two shifts, n/2 apart.
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      re[j] = Math.cos((4 * Math.PI * j) / n);
      im[j] = 0.5 * Math.sin((4 * Math.PI * j) / n);
    }
    const f = bamFields({ re, im });
    const a = bam(f.sum, f.sum, f.fftConj, f.fftFlip);
    expect(a.shift).toBeLessThan(n / 2);
  });

  it('gives an empty average for an empty selection, as shapemean returns []', () => {
    const mean = shapemean(() => v, [], 0);
    expect(mean.re.length).toBe(0);
    expect(mean.im.length).toBe(0);
    expect(new ShapeMeanAccumulator(v).mean().re.length).toBe(0);
  });

  it('averages aligned copies back to the reference, from complex or interleaved input', () => {
    const shapes = [rotateAndShift(v, 0.3, 10), rotateAndShift(v, -1.2, 200), rotateAndShift(v, 2.5, 511)];
    const a = new ShapeMeanAccumulator(v);
    const b = new ShapeMeanAccumulator(fv);
    for (const s of shapes) {
      a.add(s);
      const pairs = new Float64Array(2 * n + 6);
      for (let j = 0; j < n; j++) {
        pairs[6 + 2 * j] = s.re[j];
        pairs[6 + 2 * j + 1] = s.im[j];
      }
      b.addInterleaved(pairs, 6);
    }
    expect(a.count).toBe(3);
    expect(b.mean()).toEqual(a.mean());
    const moved = { re: v.re.map((_, j) => v.re[(j - 1 + n) % n]), im: v.im.map((_, j) => v.im[(j - 1 + n) % n]) };
    expect(relativeError(a.mean(), moved)).toBeLessThan(1e-14);
  });

  it('merges sums from accumulators with the same reference', () => {
    const shapes = [rotateAndShift(v, 0.3, 10), rotateAndShift(v, -1.2, 200), rotateAndShift(v, 2.5, 511)];
    const whole = new ShapeMeanAccumulator(v);
    shapes.forEach((s) => whole.add(s));
    const first = new ShapeMeanAccumulator(fv);
    const second = new ShapeMeanAccumulator(fv);
    first.add(shapes[0]);
    second.add(shapes[1]);
    second.add(shapes[2]);
    first.merge(second.state());
    expect(first.count).toBe(3);
    expect(relativeError(first.mean(), whole.mean())).toBeLessThan(1e-15);
  });

  it('refuses outlines of the wrong length', () => {
    const a = new ShapeMeanAccumulator(v);
    expect(() => a.add({ re: new Float64Array(256), im: new Float64Array(256) })).toThrow(RangeError);
    expect(() => a.addInterleaved(new Float32Array(2 * n), 2)).toThrow(RangeError);
  });
});

describe('BAM against the numpy reference and MATLAB (committed fixture)', () => {
  const dir = join(FIXTURES, 'bam-exp1');
  const meta = JSON.parse(readFileSync(join(dir, 'vectors.json'), 'utf8')) as Meta;
  const f64 = outlines(readFileSync(join(dir, 'outlines.f64')), (b) => new Float64Array(b), meta.f64_shapes);
  const f32 = outlines(readFileSync(join(dir, 'outlines.f32')), (b) => new Float32Array(b), meta.f32_shapes);
  const golden = JSON.parse(gunzipSync(readFileSync(join(FIXTURES, 'golden-exp1', 'golden_exp1.subset.json.gz'))).toString('utf8')) as {
    index_sets: { sets: GoldenSet[] };
  };

  it('has the fixture the tests expect', () => {
    expect(meta.points).toBe(n);
    expect(meta.vectors.map((v) => v.name)).toEqual(['first_50', 'near_tie', 'empty']);
  });

  it.each(meta.vectors.map((v) => [v.name, v] as const))('%s: shifts, angles and average match numpy to 1e-12', (_, vec) => {
    const ref = f64.get(vec.reference)!;
    const acc = new ShapeMeanAccumulator(ref);
    const alignments = vec.indices.map((i) => acc.add(f64.get(i)!));
    expect(alignments.map((a) => a.shift)).toEqual(vec.shifts);
    alignments.forEach((a, k) => expect(Math.abs(a.phi - vec.angles[k])).toBeLessThan(1e-12));
    const mean = acc.mean();
    expect(mean.re.length).toBe(vec.mean.re.length);
    if (vec.indices.length > 0) expect(relativeError(mean, vec.mean)).toBeLessThan(1e-12);
  });

  it.each(meta.f32_gate_sets)('%s: the average of Float32 outlines is within the §7.2 gate of MATLAB', (name) => {
    const set = golden.index_sets.sets.find((s) => s.name === name)!;
    const mean = shapemean((i) => f32.get(i)!, set.indices.map((i) => i - 1), set.reference_index - 1);
    const error = relativeError(mean, set.mean);
    // About 1e-8 is expected (the reference gives 3e-9 to 1e-8).
    expect(error).toBeLessThan(GATE);
    expect(error).toBeLessThan(1e-7);
  });
});

describe.skipIf(!haveData)('BAM on the Experiment 1 bundle: all five golden sets (SSE_EXAMPLE_DATA)', () => {
  it('averages every golden set within the §7.2 gate, from the bundle\'s Float32 outlines', () => {
    const manifest = JSON.parse(readFileSync(join(BUNDLE, 'manifest.json'), 'utf8')) as {
      layers: { points: { files: Record<string, { path: string }> }; shapes: { chunks: { count: number; outlines: { path: string } }[] } };
    };
    const u16 = (path: string) => {
      const b = readFileSync(join(BUNDLE, path));
      return new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    };
    const chunkOf = u16(manifest.layers.points.files.chunk.path);
    const slotOf = u16(manifest.layers.points.files.slot.path);
    const chunks = manifest.layers.shapes.chunks.map((c) => {
      const b = readFileSync(join(BUNDLE, c.outlines.path));
      return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    });
    const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as { index_sets: { sets: GoldenSet[] } };
    for (const set of golden.index_sets.sets) {
      const acc = new ShapeMeanAccumulator(outlineOf(set.reference_index - 1));
      for (const i of set.indices) acc.addInterleaved(chunks[chunkOf[i - 1]], slotOf[i - 1] * 2 * n);
      const error = relativeError(acc.mean(), set.mean);
      if (process.env.BAM_REPORT) console.log(`${set.name} n=${set.indices.length}: ${error.toExponential(2)}`);
      expect(error, set.name).toBeLessThan(GATE);
      expect(error, set.name).toBeLessThan(1e-7);
    }

    function outlineOf(shape: number): ComplexArray {
      const data = chunks[chunkOf[shape]];
      const at = slotOf[shape] * 2 * n;
      return { re: Float64Array.from({ length: n }, (_, j) => data[at + 2 * j]), im: Float64Array.from({ length: n }, (_, j) => data[at + 2 * j + 1]) };
    }
  });
});

/**
 * Tests for the validation harness (ticket E7), on the committed Experiment 1 fixture: every case
 * passes on it, each kind of damage fails the case that should catch it (and only that case), the
 * intermediate display stages are compared up to the PCA sign while the final ones are not, and
 * the command line's exit codes.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket E7).
 */
import { readFileSync } from 'node:fs';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { allPassed, DatasetMismatchError, formatReport, runGoldenCases, type CaseResult, type GoldenComplex, type GoldenFile, type ValidationInput } from './cases';
import { main } from './cli.node';

const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'golden-exp1');
const own = (bytes: Buffer): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

/** A fresh copy of the fixture's inputs, safe to damage. */
function fixture(): ValidationInput {
  return {
    score: new Float64Array(own(readFileSync(join(FIXTURE, 'score_xy.f64')))),
    dims: 2,
    stack: new Uint16Array(own(readFileSync(join(FIXTURE, 'stack.u16')))),
    golden: JSON.parse(gunzipSync(readFileSync(join(FIXTURE, 'golden_exp1.subset.json.gz'))).toString('utf8')) as GoldenFile,
    groupHistogramsCsv: readFileSync(join(FIXTURE, '4_Table_Group_Histograms.csv'), 'utf8'),
  };
}

const failed = (results: CaseResult[]): string[] => results.filter((r) => r.status === 'fail').map((r) => r.name);
const negate = (z: GoldenComplex): GoldenComplex => ({ re: z.re.map((v) => -v), im: z.im.map((v) => -v) });

describe('runGoldenCases on the Experiment 1 fixture', () => {
  it('passes every case, and skips none (the averages and FFT fields are in averages.ts and golden-averages.ts)', () => {
    const results = runGoldenCases(fixture());
    expect(failed(results)).toEqual([]);
    expect(allPassed(results)).toBe(true);
    expect(results.filter((r) => r.status === 'skip').map((r) => r.name)).toEqual([]);
    expect(new Set(results.map((r) => r.kind))).toEqual(new Set(['slicer bins', 'references', 'display', 'groups']));
    expect(formatReport(results)).toMatch(/\n20 passed, 0 failed, 0 skipped$/);
  });

  it('fails the case that should catch each kind of damage, and no other', () => {
    const damage: [string, (input: ValidationInput) => void, string[]][] = [
      ['a shape moved to another x slice in the golden file', (i) => void (i.golden.slicer.x.bin[10] += 1), ['slicer.x.bins']],
      ['a bound one bit off', (i) => void (i.golden.slicer.y.bounds[2] = nextUp(i.golden.slicer.y.bounds[2])), ['slicer.y.bins']],
      ['a wrong slice reference', (i) => void (i.golden.slicer.x.slices[1].reference_index += 1), ['references.slicer.x']],
      ['a wrong index-set medoid', (i) => void (i.golden.index_sets.sets[0].reference_index += 1), ['references.index_set.first_50']],
      ['a wrong group medoid', (i) => void (i.golden.groups.groups[1].reference_index += 1), ['references.groups']],
      ['a display stage 1e-9 off', (i) => void (i.golden.slicer.y.slices[2].display.re[3] *= 1 + 1e-9), ['display.y.strict']],
      ['afterSign with the opposite sign', (i) => void (i.golden.slicer.x.slices[0].after_sign = negate(i.golden.slicer.x.slices[0].after_sign)), ['display.x.strict']],
      ['a wrong square angle', (i) => void (i.golden.slicer.squares.cells.find((c) => c.n > 0)!.pca_theta = 1), ['display.squares.up-to-sign']],
      ['one shape in another stack (the medoids do not move)', (i) => void (i.stack[0] = 60), ['groups.counts', 'groups.square_csv']],
      ['one count changed in the CSV', (i) => void (i.groupHistogramsCsv = i.groupHistogramsCsv!.replace('y_3_x_3,172,', 'y_3_x_3,173,')), ['groups.square_csv']],
    ];
    for (const [what, harm, expected] of damage) {
      const input = fixture();
      harm(input);
      expect(failed(runGoldenCases(input)), what).toEqual(expected);
    }
  });

  it('compares signTerm, theta and afterRotation up to the PCA sign (plan E7)', () => {
    // As MATLAB's SVD can choose: the opposite axis, so θ + π, the rotated shape negated, the opposite sign term.
    const input = fixture();
    for (const slice of input.golden.slicer.x.slices) {
      slice.pca_theta += slice.pca_theta > 0 ? -Math.PI : Math.PI;
      slice.after_rotation = negate(slice.after_rotation);
      slice.sign_term = -slice.sign_term;
    }
    const results = runGoldenCases(input);
    expect(failed(results)).toEqual([]);
    const x = results.find((r) => r.name === 'display.x.up-to-sign')!;
    expect(x.maxError).toBeLessThan(1e-12);
    expect(x.detail).toContain(`(${input.golden.slicer.x.slices.length} flipped)`);
    expect(results.find((r) => r.name === 'display.y.up-to-sign')!.detail).toContain('(0 flipped)');
  });

  // Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B: A's review of #73, point 1.
  it('fails when the golden file lacks slices, squares or index sets, instead of passing on nothing', () => {
    const input = fixture();
    input.golden.slicer.x.slices = [];
    input.golden.slicer.squares.cells = [];
    input.golden.index_sets.sets = [];
    const results = runGoldenCases(input);
    expect(failed(results)).toEqual(['references.slicer.x', 'references.squares', 'references.index_sets']);
    expect(results.find((r) => r.name === 'references.slicer.x')!.maxError).toBe(5);
    expect(results.find((r) => r.name === 'references.squares')!.maxError).toBe(25);
  });

  it('counts a slice or square number outside the grid, or repeated, as differing rather than crashing', () => {
    const input = fixture();
    input.golden.slicer.x.slices[0].slice = 99;
    input.golden.slicer.squares.cells[1].y_slice = 0; // 1-based: 0 is outside
    input.golden.slicer.y.slices[1].slice = input.golden.slicer.y.slices[0].slice;
    const results = runGoldenCases(input);
    expect(failed(results)).toEqual(['references.slicer.x', 'references.slicer.y', 'references.squares']);
    // Slice 99 and the missing slice 1 count twice; likewise the repeat in y and the square.
    expect(results.filter((r) => r.status === 'fail').map((r) => r.maxError)).toEqual([2, 2, 2]);
  });

  it('reports a different index-set medoid as an infinite error, whatever its distance sum', () => {
    const input = fixture();
    input.golden.index_sets.sets[0].reference_index = input.golden.index_sets.sets[0].indices[0] === 1 ? 2 : 1;
    const set = runGoldenCases(input).find((r) => r.name === 'references.index_set.first_50')!;
    expect([set.status, set.maxError]).toEqual(['fail', Infinity]);
    expect(set.detail).toMatch(/^medoid differs: index \d+ \(MATLAB \d+\)/);
  });

  // Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B: A's review of #73, point 2.
  it('refuses a flip of only some of signTerm, theta and afterRotation', () => {
    const partial: [string, (slice: GoldenFile['slicer']['x']['slices'][number]) => void][] = [
      ['afterRotation only', (sl) => void (sl.after_rotation = negate(sl.after_rotation))],
      ['theta and signTerm only', (sl) => void ((sl.pca_theta += sl.pca_theta > 0 ? -Math.PI : Math.PI), (sl.sign_term = -sl.sign_term))],
      ['signTerm only', (sl) => void (sl.sign_term = -sl.sign_term)],
      ['theta only', (sl) => void (sl.pca_theta += Math.PI)],
    ];
    for (const [what, flip] of partial) {
      const input = fixture();
      flip(input.golden.slicer.x.slices[0]);
      expect(failed(runGoldenCases(input)), what).toEqual(['display.x.up-to-sign']);
    }
    // Squares have no afterRotation: theta and signTerm must still flip together.
    const input = fixture();
    const cell = input.golden.slicer.squares.cells.find((c) => c.n > 0)!;
    cell.sign_term = -(cell.sign_term as number);
    expect(failed(runGoldenCases(input))).toEqual(['display.squares.up-to-sign']);
  });

  it('reports a CSV that holds the same counts but not the same bytes', () => {
    const input = fixture();
    input.groupHistogramsCsv = input.groupHistogramsCsv!.replaceAll('\n', '\r\n');
    const csv = runGoldenCases(input).find((r) => r.name === 'groups.square_csv')!;
    expect([csv.status, csv.maxError]).toEqual(['fail', 0]);
    expect(csv.detail).toContain('NOT byte-identical');
  });

  it('skips the CSV case when no CSV is given', () => {
    const input = fixture();
    delete input.groupHistogramsCsv;
    expect(runGoldenCases(input).find((r) => r.name === 'groups.square_csv')!.status).toBe('skip');
  });
});

describe('npm run validate (main)', () => {
  it('exits 0 on the fixture and prints one line per case', async () => {
    const lines: string[] = [];
    expect(await main(['--fixture', FIXTURE], (l) => lines.push(l))).toBe(0);
    const report = lines.join('\n');
    expect(report).toMatch(/^PASS {2}groups\.square_csv /m);
    expect(report).toMatch(/^PASS {2}averages\.index_set\.random_500_seed_42 /m); // A, E7 week 5
    expect(report).toMatch(/^SKIP {2}averages\.group\.siControl /m);
    expect(report).toMatch(/^PASS {2}fft\.from_outlines /m);
    expect(report).toMatch(/^PASS {2}averages\.slicer\.squares /m);
    expect(report).toContain('30 passed, 0 failed, 6 skipped');
  });

  // Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B: A's review of #73, points 3 and 4.
  it('exits 1 when a case fails, on a damaged copy of the fixture', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'sse-e7-'));
    try {
      for (const name of ['score_xy.f64', 'stack.u16', '4_Table_Group_Histograms.csv']) await copyFile(join(FIXTURE, name), join(dir, name));
      const golden = fixture().golden;
      golden.slicer.y.slices[0].display.re[0] *= 1.0001;
      await writeFile(join(dir, 'golden_exp1.subset.json.gz'), gzipSync(JSON.stringify(golden)));
      const lines: string[] = [];
      expect(await main(['--fixture', dir], (l) => lines.push(l))).toBe(1);
      expect(lines.join('\n')).toMatch(/^FAIL {2}display\.y\.strict /m);
      // The copy has no slicer_outlines.f32, so the six slicer averages are skipped too, and so are
      // A's seven averages and fft.from_outlines; the two Float64 FFT cases still pass.
      expect(lines.join('\n')).toContain('21 passed, 1 failed, 14 skipped');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('exits 2 for another dataset and 3 when the harness crashes, never 1', async () => {
    const lines: string[] = [];
    const log = (l: string): void => void lines.push(l);
    const mismatch = (): never => {
      throw new DatasetMismatchError('The bundle has 37818 shapes');
    };
    const bug = (): never => {
      throw new TypeError("Cannot read properties of undefined (reading 'length')");
    };
    const engineRange = (): never => {
      throw new RangeError('Slice count must be 1 to 65535, not 0');
    };
    expect(await main(['--fixture', FIXTURE], log, mismatch)).toBe(2);
    expect(await main(['--fixture', FIXTURE], log, bug)).toBe(3);
    expect(await main(['--fixture', FIXTURE], log, engineRange)).toBe(3);
    expect(lines.filter((l) => l.startsWith('validate: the harness crashed: '))).toHaveLength(2);
    expect(lines.join('\n')).not.toContain("is it the golden file's dataset");
  });

  // Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B (E7, week 5).
  it('exits 3 when averaging crashes', async () => {
    const lines: string[] = [];
    const broken = () => () => Promise.reject(new TypeError('read failed'));
    expect(await main(['--fixture', FIXTURE], (l) => lines.push(l), undefined, broken)).toBe(3);
    expect(lines.join('\n')).toContain('validate: the harness crashed: TypeError: read failed');
  });

  it('exits 2 with the usage for missing or conflicting options, and for unreadable inputs', async () => {
    const lines: string[] = [];
    const log = (l: string): void => void lines.push(l);
    expect(await main([], log)).toBe(2);
    expect(await main(['--bundle', 'x'], log)).toBe(2);
    expect(await main(['--fixture', FIXTURE, '--golden', 'g.json'], log)).toBe(2);
    expect(await main(['--unknown'], log)).toBe(2);
    expect(await main(['--fixture', join(FIXTURE, 'nothing-here')], log)).toBe(2);
    expect(lines.filter((l) => l.startsWith('validate: '))).toHaveLength(5);
    expect(lines.join('\n')).toContain('npm run validate -- --fixture <dir>');
  });
});

/** The next double above `x`. */
function nextUp(x: number): number {
  const f = new Float64Array([x]);
  const bits = new BigInt64Array(f.buffer);
  bits[0] += x >= 0 ? 1n : -1n;
  return f[0];
}

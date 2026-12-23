/**
 * Tests for the validation harness (ticket E7), on the committed Experiment 1 fixture: every case
 * passes on it, each kind of damage fails the case that should catch it (and only that case), the
 * intermediate display stages are compared up to the PCA sign while the final ones are not, and
 * the command line's exit codes.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket E7).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { allPassed, formatReport, runGoldenCases, type CaseResult, type GoldenComplex, type GoldenFile, type ValidationInput } from './cases';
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
  it('passes every case, and skips only the E4 averages', () => {
    const results = runGoldenCases(fixture());
    expect(failed(results)).toEqual([]);
    expect(allPassed(results)).toBe(true);
    expect(results.filter((r) => r.status === 'skip').map((r) => r.name)).toEqual(['averages']);
    expect(new Set(results.map((r) => r.kind))).toEqual(new Set(['slicer bins', 'references', 'display', 'groups', 'averages']));
    expect(formatReport(results)).toMatch(/\n20 passed, 0 failed, 1 skipped$/);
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
    expect(results.find((r) => r.name === 'display.x.up-to-sign')!.maxError).toBeLessThan(1e-12);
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
    expect(report).toMatch(/^SKIP {2}averages /m);
    expect(report).toContain('20 passed, 0 failed, 1 skipped');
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

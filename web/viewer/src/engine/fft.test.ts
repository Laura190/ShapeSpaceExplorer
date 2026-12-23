// Unit tests for the radix-2 FFT (ticket E4): impulse, Parseval, round trip, and a direct DFT.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E4).
import { describe, expect, it } from 'vitest';
import type { ComplexArray } from './complex';
import { fft, ifft } from './fft';

/** A fixed pseudo-random vector (no data needed). */
function vector(n: number, seed = 1): ComplexArray {
  let s = seed;
  const next = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31) * 2 - 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    re[k] = next();
    im[k] = next();
  }
  return { re, im };
}

/** The DFT by its definition, O(n²), with each angle reduced exactly (kn mod n). */
function dft(z: ComplexArray): ComplexArray {
  const n = z.re.length;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < n; j++) {
      const t = (-2 * Math.PI * ((k * j) % n)) / n;
      re[k] += z.re[j] * Math.cos(t) - z.im[j] * Math.sin(t);
      im[k] += z.re[j] * Math.sin(t) + z.im[j] * Math.cos(t);
    }
  }
  return { re, im };
}

const maxDiff = (a: ComplexArray, b: ComplexArray) =>
  a.re.reduce((m, _, k) => Math.max(m, Math.hypot(a.re[k] - b.re[k], a.im[k] - b.im[k])), 0);
const norm2 = (a: ComplexArray) => a.re.reduce((s, _, k) => s + a.re[k] ** 2 + a.im[k] ** 2, 0);

describe('fft', () => {
  it('turns an impulse at 0 into all ones, and a shifted impulse into a pure phase', () => {
    const n = 512;
    const z = { re: new Float64Array(n), im: new Float64Array(n) };
    z.re[0] = 1;
    const one = fft(z);
    expect(Math.max(...one.re.map((v) => Math.abs(v - 1)))).toBe(0);
    expect(Math.max(...one.im.map(Math.abs))).toBe(0);
    z.re[0] = 0;
    z.re[3] = 1;
    const shifted = fft(z);
    for (let k = 0; k < n; k++) {
      expect(shifted.re[k]).toBeCloseTo(Math.cos((-2 * Math.PI * 3 * k) / n), 14);
      expect(shifted.im[k]).toBeCloseTo(Math.sin((-2 * Math.PI * 3 * k) / n), 14);
    }
  });

  it.each([1, 2, 8, 64, 512])('agrees with the DFT by definition (n = %i)', (n) => {
    const z = vector(n, n);
    expect(maxDiff(fft(z), dft(z)) / Math.sqrt(norm2(z))).toBeLessThan(1e-14);
  });

  it('keeps Parseval: Σ|X|² = N·Σ|x|²', () => {
    const z = vector(512);
    expect(Math.abs(norm2(fft(z)) / 512 - norm2(z)) / norm2(z)).toBeLessThan(1e-14);
  });

  it('ifft undoes fft, dividing by N as MATLAB does', () => {
    const z = vector(512, 7);
    expect(maxDiff(ifft(fft(z)), z)).toBeLessThan(1e-15);
    const ones = { re: new Float64Array(512).fill(1), im: new Float64Array(512) };
    expect(ifft(ones).re[0]).toBe(1);
  });

  it('leaves its input unchanged', () => {
    const z = vector(64);
    const copy = { re: z.re.slice(), im: z.im.slice() };
    fft(z);
    ifft(z);
    expect(z).toEqual(copy);
  });

  it('refuses a size that is not a power of two', () => {
    expect(() => fft(vector(500))).toThrow(RangeError);
    expect(() => fft({ re: new Float64Array(4), im: new Float64Array(3) })).toThrow(RangeError);
  });
});

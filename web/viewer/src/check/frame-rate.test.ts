// Unit tests for the drawing check's measurement helpers (no DOM).
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (week 4, X0 decision 2).
// Updated the same day: drawing variants and the comparison table.
import { describe, expect, it } from 'vitest';
import { VIEWER_DRAWING } from '../components/drawing';
import {
  browserFromUserAgent,
  DRAWING_VARIANTS,
  drawingFromSearch,
  formatReport,
  isGenericRenderer,
  isSoftwareRenderer,
  softwareFromRenderer,
  panTarget,
  summariseFrames,
  type CheckScatterReport,
} from './frame-rate';

describe('summariseFrames', () => {
  it('gives the median and the 95th-percentile interval as frame rates', () => {
    // 95 frames at 60 Hz and 5 slow ones of 50 ms.
    const intervals = [...Array<number>(95).fill(1000 / 60), ...Array<number>(5).fill(50)];
    expect(summariseFrames(intervals)).toEqual({ frames: 100, medianFps: 60, slowest5PctFps: 20, worstFrameMs: 50 });
  });

  it('does not depend on the order of the intervals', () => {
    const a = [10, 20, 30, 40, 16.7, 16.7, 16.7];
    expect(summariseFrames([...a].reverse())).toEqual(summariseFrames(a));
  });

  it('refuses an empty run', () => {
    expect(() => summariseFrames([])).toThrow(RangeError);
  });
});

describe('panTarget', () => {
  it('makes two turns of radius 0.4, starting and ending at the same point', () => {
    for (const t of [0, 0.1, 0.33, 0.9]) expect(Math.hypot(...panTarget(t))).toBeCloseTo(0.4, 12);
    expect(panTarget(0)[0]).toBeCloseTo(0.4, 12);
    expect(panTarget(0.5)[0]).toBeCloseTo(0.4, 12);
    expect(panTarget(0.25)[0]).toBeCloseTo(-0.4, 12);
  });
});

describe('isSoftwareRenderer', () => {
  it.each([
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', true],
    ['llvmpipe (LLVM 15.0.7, 256 bits)', true],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)', true],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', false],
    ['Apple M2', false],
    ['NVIDIA GeForce GTX 980, or similar', false],
  ])('%s → %s', (renderer, software) => {
    expect(isSoftwareRenderer(renderer)).toBe(software);
  });
});

describe('isGenericRenderer', () => {
  it('knows Safari\'s "Apple GPU", which it reports even when rendering in software', () => {
    expect(isGenericRenderer('Apple GPU')).toBe(true);
    expect(isGenericRenderer('Apple M2')).toBe(false);
    expect(isGenericRenderer('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe(false);
  });
});

describe('softwareFromRenderer', () => {
  it.each([
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', true, false],
    ['llvmpipe (LLVM 15.0.7, 256 bits)', true, true],
    ['llvmpipe (LLVM 15.0.7, 256 bits)', false, true],
    ['WebKit WebGL', false, null],
    ['Mozilla', false, null],
    ['Apple GPU', true, null],
  ] as const)('%s (unmasked: %s) → %s', (renderer, unmasked, expected) => {
    expect(softwareFromRenderer(renderer, unmasked)).toBe(expected);
  });
});

describe('browserFromUserAgent', () => {
  it.each([
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.86',
      'Edge 131.0.2903.86',
    ],
    [
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Chrome 131.0.0.0',
    ],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0', 'Firefox 133.0'],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
      'Safari 18.2',
    ],
    ['curl/8.0', 'unknown'],
  ])('%s', (ua, expected) => {
    expect(browserFromUserAgent(ua)).toBe(expected);
  });
});

describe('formatReport', () => {
  const base: CheckScatterReport = {
    dataset: 'Experiment 3 (folder exp3)',
    shapes: 37818,
    readMs: 412.3,
    drawMs: 655.6,
    pan: { frames: 600, medianFps: 60, slowest5PctFps: 58.8, worstFrameMs: 25, seconds: 10 },
    webgl: { version: 2, renderer: 'Apple M2', vendor: 'Apple', unmasked: true, software: false },
    drawError: null,
    browser: 'Safari 18.2',
    userAgent: 'UA',
    devicePixelRatio: 2,
    canvasCss: [1440, 800],
    canvasDevice: [2880, 1600],
    screen: [1440, 900],
    hiddenDuringRun: false,
  };

  it('lists the numbers the client copies back', () => {
    const text = formatReport(base);
    for (const line of [
      'Median frame rate: 60 fps',
      'Slowest 5% of frames: 58.8 fps',
      'Time to draw: 656 ms',
      'Graphics: Apple M2',
      'Acceleration: hardware',
      'Browser: Safari 18.2',
      'Device pixel ratio: 2',
      'Canvas: 1440 x 800 CSS px, 2880 x 1600 device px',
      'Screen: 1440 x 900 CSS px',
    ]) {
      expect(text).toContain(line);
    }
    expect(text).not.toContain('Warning');
  });

  it('says so when WebGL could not start', () => {
    const text = formatReport({
      ...base,
      pan: null,
      drawMs: null,
      canvasCss: null,
      canvasDevice: null,
      webgl: { version: 0, renderer: 'none', vendor: 'none', unmasked: false, software: true },
      drawError: 'This browser could not start WebGL for the scatter plot (Error).',
    });
    expect(text).toContain('WebGL: could not start WebGL');
    expect(text).toContain('Median frame rate: not run');
    expect(text).toContain('Drawing error: This browser could not start WebGL');
  });

  it('flags a software renderer, a masked one and a hidden window', () => {
    const text = formatReport({
      ...base,
      webgl: { version: 2, renderer: 'llvmpipe', vendor: 'Mesa', unmasked: false, software: true },
      hiddenDuringRun: true,
    });
    expect(text).toContain('Acceleration: SOFTWARE');
    expect(text).toContain('(masked by the browser)');
    expect(text).toContain('Warning: the window was hidden');
  });

  it('says acceleration is unknown when the renderer name is masked', () => {
    const text = formatReport({
      ...base,
      webgl: { version: 2, renderer: 'WebKit WebGL', vendor: 'WebKit', unmasked: false, software: null },
    });
    expect(text).toContain('Acceleration: unknown (the browser hides the graphics name)');
  });

  it('says acceleration is unknown when the browser hides the renderer', () => {
    const text = formatReport({
      ...base,
      webgl: { version: 2, renderer: 'Apple GPU', vendor: 'Apple Inc.', unmasked: true, software: null },
    });
    expect(text).toContain('Acceleration: unknown');
  });

  it('names the drawing settings of a single run: the viewer\'s unless another was asked for', () => {
    expect(formatReport(base)).toContain("Drawing: viewer's: 3 px round, blended");
    expect(formatReport({ ...base, drawing: DRAWING_VARIANTS[2] })).toContain('Drawing: 3 px square, blended');
  });

  it('gives a comparison as one table, with the client\'s numbers in it', () => {
    const pan = (medianFps: number, slowest5PctFps: number, frames: number) => ({
      frames,
      medianFps,
      slowest5PctFps,
      worstFrameMs: 50,
      seconds: 10,
    });
    const text = formatReport({
      ...base,
      pan: null,
      drawMs: null,
      comparison: [
        { variant: DRAWING_VARIANTS[0], pan: pan(29.9, 20, 261), drawMs: 270.2 },
        { variant: DRAWING_VARIANTS[5], pan: pan(60, 58.1, 598), drawMs: 180 },
      ],
    });
    const lines = text.split('\n');
    expect(lines[0]).toBe('ShapeSpaceExplorer drawing check: drawing settings compared');
    expect(lines[2]).toMatch(/^Drawing +\| Median fps \| Slowest 5% \| Frames +\| Time to draw$/);
    expect(lines[3]).toMatch(/^viewer's: 3 px round, blended +\| +29\.9 \| +20 \| 261 in 10 s +\| 270 ms$/);
    expect(lines[4]).toMatch(/^2 px square, no blending +\| +60 \| +58\.1 \| 598 in 10 s +\| 180 ms$/);
    // The columns line up.
    expect(new Set(lines.slice(2, 5).map((l) => l.indexOf('|'))).size).toBe(1);
    expect(text).not.toContain('Median frame rate');
    expect(text).not.toContain('Time to draw:');
    expect(text).toContain('Graphics: Apple M2');
  });
});

describe('drawing variants', () => {
  it('start with the viewer\'s settings and have distinct names and settings', () => {
    expect(DRAWING_VARIANTS[0].settings).toBe(VIEWER_DRAWING);
    expect(new Set(DRAWING_VARIANTS.map((v) => v.name)).size).toBe(DRAWING_VARIANTS.length);
    expect(new Set(DRAWING_VARIANTS.map((v) => JSON.stringify(v.settings))).size).toBe(DRAWING_VARIANTS.length);
  });

  it('are chosen by ?drawing=, falling back to the viewer\'s', () => {
    expect(drawingFromSearch('?drawing=squares-opaque').name).toBe('squares-opaque');
    expect(drawingFromSearch('?seconds=1&drawing=small').settings.pointSize).toBe(2);
    expect(drawingFromSearch('')).toBe(DRAWING_VARIANTS[0]);
    expect(drawingFromSearch('?drawing=nonsense')).toBe(DRAWING_VARIANTS[0]);
  });
});

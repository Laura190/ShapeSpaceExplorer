/**
 * V1 bake-off page: regl-scatterplot (throwaway; deleted before V1 merges).
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
 */
import createScatterplot from 'regl-scatterplot';
import {
  bundleBase, gpuInfo, lassoPolygon, loadPoints, measureFrames, nextFrame, panTarget, report,
  sameIndices, selectInPolygon, stackPalette,
} from './common';

async function run() {
  const results: Record<string, unknown> = { library: 'regl-scatterplot', ua: navigator.userAgent, gpu: gpuInfo() };
  const canvas = document.querySelector<HTMLCanvasElement>('#plot')!;

  // 1. First draw: from reading the files to the first drawn frame.
  const t0 = performance.now();
  const pts = await loadPoints(bundleBase());
  const tLoaded = performance.now();
  // ?scale=constant keeps points 3 px at every zoom, as deck.gl does (regl's default grows them);
  // ?perf=1 turns on performanceMode (square points, no blending). Set only at creation.
  const params = new URLSearchParams(location.search);
  const scale = params.get('scale') ?? 'asinh';
  const perf = params.get('perf') === '1';
  // ?size=fixed gives the canvas size explicitly instead of 'auto' (which watches it for resizes).
  const fixed = params.get('size') === 'fixed';
  results.variant = { pointScaleMode: scale, performanceMode: perf, size: fixed ? 'fixed' : 'auto' };
  const scatterplot = createScatterplot({
    canvas, width: fixed ? canvas.clientWidth : 'auto', height: fixed ? canvas.clientHeight : 'auto', pointSize: 3,
    pointScaleMode: scale as 'asinh' | 'linear' | 'constant', performanceMode: perf,
  });
  const { index, colours } = stackPalette(pts.stack);
  await scatterplot.draw({ x: pts.x, y: pts.y, valueA: index }, { zDataType: 'categorical' });
  await nextFrame();
  results.n = pts.n;
  results.first_draw_ms = +(performance.now() - t0).toFixed(1);
  results.of_which_read_ms = +(tLoaded - t0).toFixed(1);

  // 2. Pan/zoom: 10 s along the same circular path as the deck.gl page, at distance 0.5 (zoom 2).
  results.pan = await measureFrames(10_000, (t) => {
    void scatterplot.set({ cameraTarget: panTarget(t), cameraDistance: 0.5 });
  });
  await scatterplot.set({ cameraTarget: [0, 0], cameraDistance: 1 });
  await nextFrame();

  // 3. Lasso: the same polygon; the library's own lasso, then the shared CPU step, compared.
  const poly = lassoPolygon(pts.x, pts.y);
  const t1 = performance.now();
  const selected = await new Promise<number[]>((resolve) => {
    const off = scatterplot.subscribe('select', ({ points }: { points: number[] }) => {
      scatterplot.unsubscribe(off);
      resolve(points);
    });
    scatterplot.lassoSelect(poly, { isGl: true });
  });
  const libraryMs = performance.now() - t1;
  const t2 = performance.now();
  const cpu = selectInPolygon(pts.x, pts.y, poly);
  const cpuMs = performance.now() - t2;
  results.lasso = {
    library_ms: +libraryMs.toFixed(1),
    library_count: selected.length,
    cpu_ms: +cpuMs.toFixed(1),
    cpu_count: cpu.length,
    same_indices: sameIndices(selected, cpu),
  };
  scatterplot.deselect();
  await nextFrame();

  // 4. Recolour all points by stack: time to the next drawn frame.
  const t3 = performance.now();
  const drawn = new Promise<void>((resolve) => {
    const off = scatterplot.subscribe('draw', () => {
      scatterplot.unsubscribe(off);
      resolve();
    });
  });
  void scatterplot.set({ colorBy: 'valueA', pointColor: colours });
  await drawn;
  await nextFrame();
  results.recolour_ms = +(performance.now() - t3).toFixed(1);

  report(results);
}

run().catch((e: unknown) => report({ error: String(e) }));

/**
 * V1 bake-off page: deck.gl (throwaway; deleted before V1 merges). deck.gl has no lasso, so the
 * selection step is the shared CPU point-in-polygon (brief A, week 2).
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
 */
import { Deck, OrthographicView } from '@deck.gl/core';
import { ScatterplotLayer } from '@deck.gl/layers';
import {
  bundleBase, gpuInfo, lassoPolygon, loadPoints, measureFrames, nextFrame, panTarget, report,
  selectInPolygon, stackPalette,
} from './common';

async function run() {
  const results: Record<string, unknown> = { library: 'deck.gl', ua: navigator.userAgent, gpu: gpuInfo() };
  const parent = document.querySelector<HTMLDivElement>('#deck')!;

  const t0 = performance.now();
  const pts = await loadPoints(bundleBase());
  const tLoaded = performance.now();
  const positions = new Float32Array(pts.n * 2);
  for (let i = 0; i < pts.n; i++) {
    positions[2 * i] = pts.x[i];
    positions[2 * i + 1] = -pts.y[i]; // OrthographicView has y down; keep MATLAB's y up.
  }
  // [-1, 1] fills the shorter side of the canvas, as distance 1 does in regl-scatterplot.
  const baseZoom = Math.log2(Math.min(parent.clientWidth, parent.clientHeight) / 2);
  let rendered: (() => void) | null = null;
  const firstFrame = new Promise<void>((resolve) => (rendered = resolve));
  const layer = (colours?: Uint8Array) =>
    new ScatterplotLayer({
      id: 'points',
      data: {
        length: pts.n,
        attributes: {
          getPosition: { value: positions, size: 2 },
          ...(colours ? { getFillColor: { value: colours, size: 4, normalized: true } } : {}),
        },
      },
      getFillColor: [168, 168, 168, 255],
      radiusUnits: 'pixels',
      getRadius: 1.5,
      stroked: false,
    });
  const deck = new Deck({
    parent,
    views: new OrthographicView({}),
    viewState: { target: [0, 0, 0], zoom: baseZoom },
    controller: false,
    layers: [layer()],
    onAfterRender: () => {
      const r = rendered;
      rendered = null;
      r?.();
    },
  });
  await firstFrame;
  results.n = pts.n;
  results.first_draw_ms = +(performance.now() - t0).toFixed(1);
  results.of_which_read_ms = +(tLoaded - t0).toFixed(1);

  results.pan = await measureFrames(10_000, (t) => {
    const [x, y] = panTarget(t);
    deck.setProps({ viewState: { target: [x, -y, 0], zoom: baseZoom + 1 } });
  });
  deck.setProps({ viewState: { target: [0, 0, 0], zoom: baseZoom } });
  await nextFrame();

  // deck.gl has no built-in lasso: the shared CPU step is the selection.
  const poly = lassoPolygon(pts.x, pts.y);
  const t2 = performance.now();
  const cpu = selectInPolygon(pts.x, pts.y, poly);
  results.lasso = { cpu_ms: +(performance.now() - t2).toFixed(1), cpu_count: cpu.length };

  const { rgba } = stackPalette(pts.stack);
  const t3 = performance.now();
  const recoloured = new Promise<void>((resolve) => (rendered = resolve));
  deck.setProps({ layers: [layer(rgba)] });
  await recoloured;
  await nextFrame();
  results.recolour_ms = +(performance.now() - t3).toFixed(1);

  report(results);
}

run().catch((e: unknown) => report({ error: String(e) }));

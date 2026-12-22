# V1 bake-off: regl-scatterplot against deck.gl

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A. **Date:** 2026-12-22. Ticket V1 (#13); the text for the V1 PR.
- **Decision: regl-scatterplot** (1.16.0, MIT), the plan's default, configured with an **explicit canvas size** and **`pointScaleMode: 'constant'`**. deck.gl (9.4.3) is not adopted.

## Set-up

- **Data:** Experiment 3, all 37,818 points, score dimensions 0 and 1, from a points-only bundle (`score.f64` row-major, `stack.u16`; A's scratch dump of `CellShapeData_slim` `set.SCORE`, same layout as C3). Positions normalised in Float64 to [-1, 1] with one scale for both axes, then Float32 (regl-scatterplot requires [-1, 1]).
- **Pages:** `web/viewer/bakeoff/` on the V1 branch history (commit "V1 bake-off pages"), deleted before merge. Both use the same harness (`common.ts`): loading, normalisation, lasso polygon, CPU selection, frame timing. Points are 3 px wide in both; canvas 800 × 800 CSS px, device pixel ratio 1.
- **Machine:** the development machine, NVIDIA GeForce 210 (GT218, 2009) with the Mesa nouveau driver. Browsers: Playwright's Chromium 161 and Firefox 162, **headed** on the desktop. WebGL2 is **hardware-accelerated** in both: Chromium reports `ANGLE (Mesa, NVA8, OpenGL ES 3.1)` and is not blocklisted (the same with `--ignore-gpu-blocklist`); Firefox reports its generic "GeForce 8800 GTX, or similar". Headless Chromium (SwiftShader, software) is a third column: what a user without GPU acceleration gets.
- **Tests** (each page 3 runs per browser; medians):
  - *First draw:* from starting to read the files to the first drawn frame.
  - *Pan:* 10 s of scripted panning (two circles of radius 0.4 at zoom 2), frame intervals from `requestAnimationFrame`. The display runs at 60 Hz, so 60 fps is the ceiling; "slow 5%" is the frame rate at the 95th-percentile interval.
  - *Lasso:* one fixed 24-point polygon holding exactly 5,000 points. regl-scatterplot: its own `lassoSelect`, until its `select` event. Both: the shared CPU point-in-polygon (what deck.gl needs, since it has no lasso).
  - *Recolour:* all points coloured by stack (112 labels), to the next drawn frame.
- **Driver:** a scratch Node script starting Vite and Playwright (kept with the pages as `bakeoff/run-bakeoff.mjs`).

## Results

| Browser (GPU) | Library | First draw (ms) | Pan median / slow 5% (fps) | Lasso, library (ms) | Lasso, CPU (ms) | Recolour (ms) |
|---|---|---|---|---|---|---|
| Chromium, headed (GT218, hardware) | regl, defaults | 268 | 30 / 20 | 9 | 3.5 | 39 |
| | **regl, fixed size + constant points** | 255 | **60 / 30** | 9 | 3.7 | 44 |
| | deck.gl | 163 | 60 / 30 | (none) | 3.2 | 12 |
| Firefox, headed (GT218, hardware) | regl, defaults | 327 | 20 / 15 | 23 | 4.0 | 61 |
| | **regl, fixed size + constant points** | 282 | **30 / 20** | 19 | 4.0 | 58 |
| | deck.gl | 138 | 31 / 20 | (none) | 3.0 | 56 |
| Chromium, headless (SwiftShader, software) | regl, defaults | 371 | 20 / 15 | 10 | 4.3 | 63 |
| | **regl, fixed size + constant points** | 372 | **20 / 15** | 10 | 4.1 | 67 |
| | deck.gl | 116 | **2 / 2** | (none) | 3.0 | **1,267** |

In every run regl-scatterplot's lasso and the CPU selection returned the **same 5,000 indices**.

| | regl-scatterplot | deck.gl |
|---|---|---|
| Added to the build (page alone, minified / gzip) | 219 KB / 73 KB | 765 KB / 214 KB |
| Runtime packages added | 9 (MIT, ISC) | about 35, including Apache-2.0 (`apache-arrow`, `flatbuffers`) |
| `check_licences.py npm` | passes | passes |
| Lasso | built in (interactive and `lassoSelect`) | none; we would write the drawing UI and selection |

## Why regl-scatterplot

1. **Same frame rate as deck.gl on a real GPU, once configured:** 60 fps in Chromium, and 30 against 31 in Firefox. Firefox reaches about 30 fps with either library on this machine, so that looks like the browser's own limit here.
2. **Usable without GPU acceleration,** where deck.gl is not: 20 fps against 2 fps when panning, and 67 ms against 1.3 s to recolour. Locked-down or remote lab machines can end up in software rendering.
3. **A built-in lasso** that agrees with an independent CPU selection, which U2 needs. deck.gl would need our own lasso drawing.
4. **A third of the size and a quarter of the dependencies,** with no Apache-2.0 code in the release (plan §3: bundling Apache-2.0 means distributing under GPL v3 terms).
5. deck.gl draws first faster (about 150 against 270 ms) and recolours faster in Chromium (12 against 44 ms). Both are well under the half-second where a user notices, so neither changes the choice.

## What V1 and later tickets take from this

- **Give regl-scatterplot an explicit width and height and resize it ourselves.** With `width: 'auto'` it pans at half the frame rate (30 against 60 in Chromium, 20 against 30 in Firefox), and the browser logs ResizeObserver loop errors.
- **`pointScaleMode: 'constant'`,** so points keep their size when zooming, as in MATLAB. The default (`'asinh'`) grows them.
- **Colours as hex or rgb(a).** regl-scatterplot does not accept `hsl()` strings; it drew nothing at all (a first run of this bake-off had that bug, found from the screenshots and fixed before these numbers).
- **Lasso indices** come from its `select` event; the CPU check stays as a unit test.

## Not covered

- **Integrated GPU:** no laptop with an integrated GPU was available on 2026-12-22. The plan's V1 asks for one. **Open item for X0:** run the bake-off page once on such a laptop, or on the client's Mac (R4).
- **Edge and Safari:** not measured. Edge is Chromium; Safari is WebKit, whose frame rates Playwright on Linux can't stand in for. The client checks real browsers (brief B).
- **High-DPI screens:** device pixel ratio 1 only. A 2× screen has 4× the pixels; recheck in R4.

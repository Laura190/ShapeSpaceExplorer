# Week 4 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as A. **Started:** 2026-12-23.
- **Brief:** `briefs/week-04/A-tech-lead.md` (on branch `week-04-briefs` until it merges).
- **Worktree:** `.claude/worktrees/a-week4`, branch `a-w4-check-scatter`, from `origin/master` `36cbfe1`. `node_modules` is a symlink to the main checkout's (same `package-lock.json`), to save disk.

## 2026-12-23, day 1: the drawing check page

**What:** `web/viewer/check-scatter.html` (fourth Vite entry; also added to the Pages layout check). It opens a bundle with the *Choose a folder…* picker (Chrome, Edge) or the folder upload button, draws it with the real `Scatter` component, and on **Start the 10-second test** pans it and fills a *Results to copy* box, matching `S-integrated-gpu-check.md`.

- **Measurement:** the bake-off's, unchanged, so laptop numbers compare with week 2's desktop numbers: two turns of radius 0.4 at camera distance 0.5 over 10 s; median fps = 1000 / median interval, slowest 5% = 1000 / 95th-percentile interval. Both are capped by the screen's refresh rate.
- **Box contents:** median and slowest-5% fps, longest frame, frame count, read and draw times, WebGL version, renderer and vendor (unmasked where `WEBGL_debug_renderer_info` exists, and says when masked), hardware or SOFTWARE (SwiftShader, llvmpipe, Basic Render Driver), browser and version from the user agent, `devicePixelRatio`, canvas size in CSS and device pixels, screen size, and a warning if the window was hidden during the run. If WebGL can't start, the box still appears and says "could not start WebGL" with the error.
- **Code:** `src/check/frame-rate.ts` (pure helpers plus `measureFrames`, `webglInfo`), `src/check/check-scatter.tsx`. `Scatter` gained an `onPlot` callback that hands over the plot once drawn, so the page can drive the camera; the viewer doesn't use it. `?seconds=N` shortens the run for tests.
- **Tests:** 18 unit tests (`frame-rate.test.ts`); `e2e/check-scatter.spec.ts` (run on request only; box contents; no network requests; picker button only in Chromium). Typecheck and lint clean.
- **Playwright browsers** were deleted in week 3 for disk space. The user allowed **Chromium only** to be downloaded again (scratchpad, 722 MB, to delete tonight). Firefox and WebKit are left to CI.
- **Local runs:** headless Chromium here has no WebGL by default, so the e2e test took its no-WebGL branch (the failure box). Forced to SwiftShader, Experiment 3 (37,818 points) drew in 323 ms and panned at 15 fps median and 10 fps slowest 5%, correctly flagged **SOFTWARE**. That isn't a hardware result: it shows the page tells software rendering apart, which is the failure the client's run must catch.
- **WebKit, not Chromium (user, later on 2026-12-23):** the Chromium download was deleted and WebKit (321 MB, scratchpad) installed in its place. `e2e/check-scatter.spec.ts` passes in WebKit.
- **Bug found by the WebKit run:** on Experiment 3, Playwright's WebKit on this Linux desktop panned at 17.9 fps median (14.9 slowest 5%; drawn in 536 ms) and reported the renderer as **"Apple GPU"**, which the page called *hardware*. WebKit gives that generic name whatever draws (Safari on a real Mac too), so the page can't tell hardware from software there. **Fix:** a generic name (`isGenericRenderer`) now gives "Acceleration: unknown (the browser gives only a generic graphics name)". In Safari the frame rate is the evidence; on the client's Mac, Chrome or Edge gives the real chip name. Two more unit tests (20 in `frame-rate.test.ts`).
- **Review on #67 (Copilot), fixed:** a *masked* renderer name (no `WEBGL_debug_renderer_info`, for example "WebKit WebGL") was reported as hardware. The rule is now `softwareFromRenderer(renderer, unmasked)`:
  - a software name means software;
  - a masked or generic name means **unknown**, with the box saying which;
  - only an unmasked, specific name means hardware.

  Six more unit tests; the WebKit e2e test passes.

## 2026-12-23, E4: the TypeScript port

Branch `e4-port`, from `master` after #67 merged (it was stacked on #67 until then, so this log has one history). Worktree `.claude/worktrees/a-week4-e4`.

- **What:**
  - `src/engine/fft.ts`: our own radix-2 complex FFT in Float64. Twiddles are computed directly and cached per size; `ifft` divides by N. No `fft.js` (plan §3 allowed either).
  - `src/engine/bam.ts`: `bamFields`, `bam`, `applyAlignment`, `shapemean`, and `ShapeMeanAccumulator`. The accumulator keeps a running sum, takes interleaved chunk input (`addInterleaved`), and has `merge` and `state` for E5's workers.
- **MATLAB semantics confirmed by test:** a shape that is the reference rotated by θ and shifted by k points gives `R = k − 1` and `phi = −θ`. So the aligned shape is the reference moved by one point. This comes from BAM correlating with `flipud(v)`. The golden averages include it, so the port keeps it; it only renumbers the average's points.
- **Fixture** `web/fixtures/bam-exp1/` (2.8 MB; the largest file is 2.3 MB, under the 5 MB guard), written by `bam_reference.py --fixture`. Running it again gives identical files. The script also checks that the bundle's outlines are exactly the `.mat`'s rounded to Float32 (they are).
- **Results:**
  - Shifts equal the numpy reference's; angles and averages agree within 1e-12. Cases: `first_50`, `near_tie` and `empty`.
  - Float32 averages against MATLAB, the same as numpy's to the printed digits:

    | Set | Shapes | Error |
    |---|---|---|
    | first_50 | 50 | 9.60e-9 |
    | stack_1 | 68 | 7.45e-9 |
    | random_500_seed_42 | 500 | 3.23e-9 |
    | siKif1C | 5,009 | 8.39e-10 |
    | all | 7,845 | 1.32e-9 |

    All are about 1,000× inside the 1e-5 gate. The first three run in CI; all five run locally (`SSE_EXAMPLE_DATA`, 0.8 s).
  - Mutation checks: `>=` for the maximum (the tie rule), no 1/N in `ifft`, a cycle off by one, no flip, and the wrong rotation sign each fail between 1 and 10 tests.
- **C's five suggestions (`C-review-49.md`):**
  1. The Float32 margin is now printed per set. Smallest: `all` 646×, `siKif1C` 109×, `random_500` 6,797×.
  2. A near-tie set was added.
  3. The empty set gives `[]`, in the reference and the port.
  4. Synthetic pytest tests: `tests/test_bam_reference.py`.
  5. The nits: line references, the pairwise-sum note, `indent=1`, and "changed" only for Float32.
- **Correction to C's finding 1:** the 646× margin belongs to shape **7099** (relative gap 4.0e-8). Shape 3500 has the narrowest gap (1.5e-9), but a margin of 1,451×, because Float32 moves its gap less. Both are in `near_tie`.
- **Deviation from the brief:** the brief named `bam_reference.py --vectors`. It is now `--fixture DIR --bundle DIR`, which writes binary outlines plus `vectors.json` instead of one JSON file. That's smaller and also covers the Float32 gate in CI.
- **Checks:** viewer typecheck and lint clean, 183 tests pass (2 skipped without data). Converter: ruff clean, 203 tests pass.

## 2026-12-23, day 5: E5 started (single-accumulator exact path)

Branch `e5-reducer`, from `e4-port` (#74), which it needs for `bam.ts`. Worktree `.claude/worktrees/a-week4-e5`.

- **What:**
  - `src/engine/stream-mean.ts`: `streamShapeMean(pool, source, layout, reference, indices, options)`. It groups the selection by chunk (`planChunks`). For each chunk, it reads the needed outlines from the `DataSource` and moves the bytes to an engine worker (task `shapemean-chunk`). The worker returns that chunk's aligned sums.
  - The main thread merges the sums **in chunk order**, so the result is bit-identical whatever the pool's size or the order in which workers finish. It differs from MATLAB's single running sum only in the order of additions (under 1e-12 in tests; about 1e-16 per shape).
  - At most `window` chunks (pool size + 2) are between read and sum at once.
  - Also `readOutline` (one outline in Float64, for the reference).
  - `src/engine/restarts.ts`: `RestartCoalescer`, for the rule in plan E3 and E5. A new request cancels the running job no sooner than 100 ms after the pool's last cancel. A newer request replaces a queued one, and requests in between reject with `SupersededError` without starting. If the running job finishes before the gap is over, the latest request starts with no cancel at all. Coalescers on one pool share a `CancelSpacing`.
  - `engine.worker.ts` serves the new task. `outline-cache.ts`: `readOutlineLayout` is split out of `openOutlineCache` (unchanged otherwise; told B), so E5 reuses its table checks.
- **Reads:** E5 reads straight from the source, not through E2's display cache (plan G4; the cache's own notes say so). The first version read each chunk from its first selected slot to its last.
  - Experiment 1's chunks are not in index order: its first 50 shapes are in 7 of its 8 chunks. So `first_50` read **9.3 MiB** for 50 outlines.
  - It now uses X0 decision 3's rule, as the cache does: under 32 selected per 1,024 slots, read slot by slot. `first_50` now reads 0.2 MiB and `stack_1` 0.3 MiB, with bit-identical results.
- **Results (Experiment 1, all five golden sets, streamed from the bundle on disk; in-process workers in Node, pool of 4):** the errors are the same as E4's, as they should be.

    | Set | Shapes | Error vs MATLAB | Chunks | Read | Time |
    |---|---|---|---|---|---|
    | first_50 | 50 | 9.60e-9 | 7 | 0.2 MiB | 39 ms |
    | stack_1 | 68 | 7.45e-9 | 7 | 0.3 MiB | 13 ms |
    | random_500_seed_42 | 500 | 3.23e-9 | 8 | 29.9 MiB | 44 ms |
    | siKif1C | 5,009 | 8.39e-10 | 8 | 29.9 MiB | 303 ms |
    | all | 7,845 | 1.32e-9 | 8 | 30.6 MiB | 467 ms |

    The times are Node with in-process workers (no parallelism), so they're only a rough guide; real Web Worker times come with the Experiment 3 heap profile.
- **CI coverage:** the E4 fixture's Float32 outlines are laid out as a synthetic bundle, with slots against index order. `first_50`, `stack_1` and `random_500_seed_42` are streamed within the gate, and within 1e-12 of a single running sum.
- **Mutation checks:** each of these breaks fails between 1 and 10 tests:
  - merging in completion order;
  - ignoring the window;
  - no 100 ms gap;
  - wrong offsets in slot reads;
  - dropping repeated shapes;
  - lanes carrying on after a failure;
  - a superseded request never settling.

  The test source now logs a read before checking its signal, so a read tried after a cancel would show.
- **Checks:** typecheck and lint clean; 301 tests pass with the example data; the build bundles the task into `engine.worker`.
- **Left for week 5 (plan E5):** many accumulators in one pass (all slices); the fixed-seed sampled mode; the Experiment 3 heap profile with real workers (E5's "done when"); and slot reads, which are not capped per chunk yet (at most 31 at once with 1,024-slot chunks).

## 2026-12-23, X0 decision 2: the client's laptop check, and drawing settings compared

Branch `a-w4-check-options`, from `master` after #74 and #75 merged. Worktree `.claude/worktrees/a-week4-check`.

- **The client's results** (via the project owner). Lenovo ThinkPad, machine type 20JX: i7 6th generation, **Intel HD Graphics 520**, 16 GB, Ubuntu, the laptop's own 1920 × 1080 screen at scale 1, canvas 1862 × 896.
  - Chrome 157, plugged in: median **29.9 fps**, slowest 5% 20 fps, 261 frames in 10 s, drawn in 270 ms.
  - Chrome 157, on battery: median **30.0 fps**, slowest 5% 20 fps, 267 frames, drawn in 495 ms.
  - Firefox 152, plugged in: median **60.8 fps**, slowest 5% 57.9 fps, 599 frames, drawn in 191 ms.
  - Every run had hardware acceleration ("ANGLE (Intel, Mesa Intel(R) HD Graphics 520 (SKL GT2), OpenGL 4.6)" in Chrome; Firefox's coarsened "Intel(R) HD Graphics 400, or similar").
  - By hand: smooth in both browsers. The laptop's own screen was used.
- **Reading:** the chip copes (Firefox at the screen's 60). Chrome's median of exactly 30 means each frame takes just over 16.7 ms, so it presents every other refresh; its slowest frames take three refreshes (20 fps). That is on decision 2's 30 fps line, not clearly above it. Battery changed only the first draw. Chrome on Linux goes through ANGLE over OpenGL (Mesa), probably its worst route.
- **What decision 2 says to do:** look at drawing settings, not the library. So the check page now has **Compare drawing settings**, which redraws the plot with six settings in turn and pans each for the usual time.
  - The six: the viewer's (3 px round, blended); 2 px round; 3 px square; 3 px round without blending; 3 px square without blending; 2 px square without blending. regl-scatterplot's `performanceMode` is the same as square without blending.
  - The box gets one table. `?drawing=NAME` draws with one setting for the single test.
  - `Scatter` takes a `drawing` prop (`src/components/drawing.ts`); the viewer's defaults are unchanged.
- **Here, in WebKit with software drawing** (Experiment 3, the client's canvas size, 5 s each): all six settings gave 5.6-5.7 fps. So in software the cost isn't the points' style. The canvas size mattered more: 17.9 fps at Playwright's default 1280 × 720 against 5.6 at 1862 × 896. The follow-up sheet (`S-drawing-settings-check.md`) therefore also asks for one run in a half-size window. On the client's chip the answer may differ, since Firefox reaches 60 at the full size.
- **Tests:** 4 new unit tests (31 in `src/check`); 2 new end-to-end tests: the comparison redraws and pans all six and gives the table, and `?drawing=` is named in the box. All 4 of the page's end-to-end tests pass in WebKit. Typecheck and lint clean.
- **Records:** the #16 comment is drafted (`A-X0-16-comment-draft.md`) for the project owner's approval; #16 stays open until the Chrome follow-up is back. `X0-decisions.md`'s outcome section is still only on `week-04-briefs`, so it isn't edited here.
- **New idea (project owner, 2026-12-23):** zoomed in far enough, show each shape's outline in place of its point, but only if it stays smooth. Written into plan §10.3 with notes: E2's cache, U2's 1,000-outline cap, points first and outlines faded in, and the same frame-rate check as the gate.
- **The client's follow-up, the same day** (Compare drawing settings; median fps, slowest 5% in brackets):
  - Chrome, full size (1862 × 896): the viewer's 30 (29.9); 2 px round 30 (29.9); 3 px square **20** (20); 3 px round without blending 30 (29.9); 3 px square without blending 29.9 (20); 2 px square without blending **20** (20).
  - Chrome, half-size window (930 × 617): all six 30 (one with a slowest 5% of 20).
  - Firefox, full size: 58.7-61.1 for all six.
  - The client: 2 px is probably a bit small.
- **Reading:** nothing lifts Chrome above 30, not smaller or opaque points, nor a third of the pixels. So the 30 is Chrome's on this laptop, not our drawing's cost. Possible causes are frame pacing with this Mesa driver, or a power setting such as Energy Saver; not looked into, since it changes nothing we build. Square points cost more on Chrome's ANGLE route (20 fps), unlike in software here. The viewer's settings give a steady 30 in Chrome (301 frames in 10 s) and 61 in Firefox.
- **Decision 2: settled with no change** (my recommendation; the #16 draft says so and awaits the project owner). The viewer keeps 3 px round, blended points. With it, X0 is done and M1 can close. The *Compare drawing settings* button stays as a diagnostic for other laptops.
- **Closed (project owner, 2026-12-23):** decision 2 settled with no change. The comment is posted on #16 and #16 is closed, so X0 is done and M1 is closed. The client has agreed to meet for the M2 sign-off in week 5; the date is still to set.

# Week 6 engineering log: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B. **Date:** 2026-12-24.
- **Brief:** `briefs/week-06/B-frontend-developer.md` (U3, the Space Slicer).

## 2026-12-24

### Day 1: records
- `0a57171` (my closing week-5 log entry) rebased onto `master` `cbae97b` as `eb32cd5`, branch
  `week5-log-m2`, one file (`briefs/week-05/B-engineering-log.md`). Ready to push; the project owner
  pushes and merges (standing rule: I commit locally only).

### U3: starting point
- Branch `u3-slicer` from `origin/master` `cbae97b`, in `.claude/worktrees/b-frontend`.
- Baseline in `web/viewer`: 382 tests pass, 8 skipped; typecheck clean.
- The store already carries `settings.slicer.{xSlices, ySlices}` (default 5 × 5, 1 to `MAX_SLICES` = 50)
  in the hash (`xs`, `ys`), from U1.

### Engine: shared with A
- A asked (cross-session) whether I had a pool or coalescer yet; I hadn't, so A's `store/engine.ts`
  (`engine` signal, `Engine {pool, source, layout, spacing, outlines}`, `coalescer(run)`,
  `followBundle()` in `main.tsx`) is the one engine. Cherry-picked A's `85eb4c5` (from `u2-average`)
  as `9fe8749`, so whichever PR merges first carries it. I asked A to abort the coalescers' jobs
  *before* terminating the pool on close, so a view sees `AbortError`, not "pool terminated"; done in
  that commit. A's note: the job signal is `AbortSignal.any([ours, closing])`.
- `engine/latest-per-frame.ts` (`LatestPerFrame`, commit `b652f7c`, alone so A can cherry-pick it): at
  most one request per animation frame, the latest only, in front of A's `RestartCoalescer`. A uses it
  for U2's selection changes. Test: a 60-frame drag (16 ms frames) with 500 ms jobs → only the last
  result arrives, cancels ≥ 100 ms apart, no errors reported.

### U3 model (no UI yet)
- `slicer/layout.ts`: `slicerLayout(score, dims, nx, ny)` (E6's `sliceAxis` and `gridSquares`, strip
  references by axis distance, square counts), `stripItems`, `squareHistogramsCsv`,
  `groupHistogramsCsvFor`. Square CSV = U6's group writer with one column `Squares` (MATLAB calls the
  same `writeToFile`).
- **Both CSVs byte-identical** to the client's `slicer_exp1_5x5_received_2026-12-23` files, from the
  real bundle's `points/` (test in `layout.test.ts`, skipped without the data). On the fixture (CI):
  bounds, bins, bin counts, step, strip references and square counts equal golden; group CSV equals
  the client's.
- `slicer/strips.ts`: `computeStrips(layout, averager, signal, onProgress)`: all `nx + ny` slices in
  **one** averager call (E7's `onePassAverager` in the view, the validator's own code path), then E6's
  `slicerDisplay` with the step. Empty slices → `null`, not averaged.
- Small change to E7: the `Averager` type takes an optional third argument `onProgress`;
  `onePassAverager` passes it to `streamShapeMeans`. Nothing else in E7 changes.
- **Strips through the view vs golden `display`** (real bundle, 5 × 5, in-process pool of 2): worst
  relative error **1.26e-8** (gate 1e-5), all 7,845 shapes in 1.1 s.
- Test gotcha: a symmetric test shape (an ellipse) collapses in the display's sign step (max + min = 0,
  S24) and scales to NaN. That's MATLAB's behaviour, not a bug; the test uses an egg shape.

### U3 view state and the tab
- `slicer/strips-state.ts`: `StripsController`, the strips' view state (`idle`, `computing` with
  progress, `done` with time taken, `error`), each tagged with its slice counts so a late result for old
  counts is never drawn. Requests go `show(layout)` → `LatestPerFrame` → A's `coalescer`.
  `pause()` (tab hidden) cancels and goes idle; showing the tab again restarts. Tests (fake timers): one
  job for both strips, progress, empty slices, a 30-value slider drag (≥ 100 ms between cancels, fewer
  than 10 jobs, last counts shown), no recompute for counts already shown, errors kept and retried.
- `components/SlicerPanel.tsx`, laid out as MATLAB's combined figure: the x strip above (blue), the y
  strip at the right (green, top = highest slice), the scatter between with the inner bounds (x blue,
  y green, as `SpaceSlicer.m:79-85`), each square's count in its corner (when it fits), and the slice
  counts by the strips. Beside it, the grid squares' group histograms (`write2Histo`). Toolbar: x and y
  counts (slider + number, 1-50, in the hash), "Equal axes", strip status, both CSV downloads, the
  legend when colouring by group.
- The figure is its own SVG + 2D canvas, not the Explorer's WebGL scatter: the strips must line up
  with the slice columns, and MATLAB's axes are fixed to the outer bounds. 7,845 points draw in a few
  ms on the canvas.
- `components/download.ts`: the group editor's download helper, moved out so the CSVs use it too
  (now takes the MIME type).
- **Departures from MATLAB, on purpose** (written into the plan's U3 row too):
  1. *Equal axes*: an option, **on** by default, because the client's figures were made with
     `axes_equal` on (their plot is wide and short). Off fills the box.
  2. *Histograms*: bars scaled to the tallest share, given in the caption (MATLAB fixes 0-1, so with
     25 squares every bar is under 17% of the axis). A grey "no group" bar is added when some shapes
     are in no group (MATLAB's histogram leaves them out; its scatter legend has "no group"). With no
     groups, one bar per square: its share of all shapes (`write2HistOverview`).
  3. Points are MATLAB's orange, or the group colours (painted in order, "no group" last) when the view
     colours by group, as `4_ShapeSlicer_combined_withGroups`.

### Looking at it (built-in browser pane)
- No Chromium on this machine and 2.1 GB of disk free, so Playwright doesn't run here (the brief: ask the
  project owner before a download). I looked at the production build (`vite preview`) in the desktop
  app's browser pane instead. The pane uploads single files only, so for this look I symlinked the
  bundles into the ignored `dist/_local/` and handed them to the folder input from a debug snippet
  (scratch only, not committed).
- **Experiment 1, 5 × 5, in the browser's Web Workers: strips averaged in 428-470 ms** (both strips,
  7,845 shapes, one pass). 40 × 12: 506 ms. Fixture subset at 50 × 5: 99 ms, with empty x slices shown.
- Bugs found by looking, fixed: square counts unreadable over the points (white halo now); the y strip's
  count labels overlapped its shapes (moved to the band's right edge); "empty" ran together in narrow
  columns (a dash with a tooltip below 40 px).
- Hidden pane = background page: `requestAnimationFrame` doesn't fire, so a request waits until the page
  is shown. In a real browser that means a hidden tab computes nothing and starts when shown. That's
  acceptable (and it's the U1 rule anyway), but it explains a "0%" in a background tab.

### Picture check: our strips against the client's figure, by eye
Client's `4_ShapeSlicer_combined_withGroups.eps` and `4_Histo_Group_square.eps` rendered with
Ghostscript (`gs -sDEVICE=png16m -r110 -dEPSCrop`), beside a screenshot of the Slicer tab on the real
Experiment 1 bundle at 5 × 5:
- **Match:** all five x shapes (round → tilted blob → elongated → thin → needle, all leaning up-right)
  and all five y shapes (top to bottom: teardrop pointing up-left, two eggs, a triangle pointing right,
  a three-pointed shape), in the same order and orientation; the strip colours; the group colours
  (siKif1C cyan, siControl dark blue, siControl painted over siKif1C); the bound lines (4 + 4); the plot's
  shape with equal axes; the histogram grid's layout (y_5 at the top) and the relative bar heights
  (y_4 x_1 siKif1C tallest, 16.6%).
- **Differ (allowed or on purpose):** line widths, fonts and marker sizes; MATLAB has tick labels and a
  ×10⁻⁶ axis, we have counts instead; MATLAB's legend sits inside the plot, ours in the toolbar; histogram
  axis (see departure 2). In the Ghostscript render two of MATLAB's horizontal bound lines look bluish.
  The code draws all y bounds in `greenCol` (`:84`), so I read that as rendering, not a difference.
- Numerically the strips are already checked: 1.26e-8 against golden `display` (above).

### Checks before handing over (branch `u3-slicer`, rebased onto `master` `1c3f946`, the briefs merge)
- `npm test`: **412 passed, 8 skipped** (34 files). Typecheck and lint clean. `npm run build` clean.
- `npm run validate` on Experiment 1 with golden and the client's group CSV: **36 passed, 0 failed,
  0 skipped** (3.3 s); on the fixture: 30 passed, 6 skipped (unchanged by the `Averager` change).
- **Not run here:** Playwright (`e2e/slicer.spec.ts`): no Chromium, and the brief asks to check with the
  project owner before a 720 MB download. CI runs it in all three browsers. I stepped through the same
  path by hand in the browser pane (counts, a slider, 50 slices with empty ones), but not the
  downloads.
- After the rebase the commit SHAs changed: A's engine is `1dc16a4` here, LatestPerFrame `d9b3e90`.

### Playwright, in WebKit (A's install)
- The project owner: use the WebKit that A downloaded (`~/.cache/ms-playwright/webkit-2413`, 316 MB,
  complete), not a Chromium of my own. Ran with a scratch config (WebKit only, port 4318, so A's server
  on 4173 isn't touched; not committed).
- `e2e/slicer.spec.ts`: **passed** in WebKit (3.8 s), downloads included.
- Whole suite in WebKit: 25 passed, 6 skipped, **1 failed**: `app-shell.spec.ts` "no request for
  bundle data (#65)". The cause is A's engine (`1dc16a4`), not U3: opening a bundle now starts the
  shared pool, and each worker fetches `assets/engine.worker-*.js` (3 requests). That's the app's own
  code, not bundle data, so the test now ignores built `/assets/*.js`. After that, app-shell and
  slicer: 7 passed. A's `u2-average` has the same failure; I sent A the identical change.
- Whole suite in WebKit after the fix: **26 passed, 6 skipped**. A applied the same text by hand as `1d5fc36` on `u2-average`; the file is byte-identical on both branches.
- Not run locally: Chromium and Firefox (CI runs them).

### Review of A's U2 (`u2-average` at `e10202a`)
- Written up in `briefs/week-06/B-reviews.md`. Ran it detached in my own worktree (A's worktree is on
  another branch; left alone): typecheck and lint clean, 419 unit tests, 36 with the data, e2e in
  WebKit 28 passed. Verdict: good to merge. One small fix first (the download URL revoked after 1 s,
  where #87 settled on 10 s). Shared helpers: downloads and stack ranges are duplicated across our
  branches; we keep one each. The view job state machines (AveragePanel, StripsController) can share
  a base if a third view needs one. A hidden Explorer doesn't cancel its run (my Slicer does).

### U2 merged first (#96): master merged into `u3-slicer`; one download helper
- Merged `origin/master` `1cd14c3` into `u3-slicer` (a merge, not a rebase: #98 is pushed and open).
  `store/engine.ts`, `latest-per-frame.ts` and the app-shell e2e fix merged with no conflict, as A
  expected. Three "both added" conflicts, both sides kept: the update notes in `app.tsx`, the U2 and U3
  styles in `style.css`, and the plan table (master's U2 row, my U3 row).
- As agreed in the review (point 2a), the second to merge does the switch: one
  `components/download.ts` with `download(data: Blob, name)` (link put in the document, 10 s revoke) and
  `downloadText(text, name, type)`. U2's `explorer/save.ts` `download` removed; AverageView, GroupEditor
  and SlicerPanel use the shared one.
- Checks after the merge: typecheck, lint, build clean; `npm test` 440 passed, 8 skipped; Playwright
  in WebKit 29 passed, 6 skipped.

### A approved #98 at `8009da7`
- A read the whole diff and reran everything, including the real-bundle tests (453 with
  `SSE_EXAMPLE_DATA`) and WebKit e2e (29 passed). The review is in A's log (`a-week6`, `2a9f4b6`). The
  project owner merges.
- For week 7, from A: "Equal axes" is component state only, so a reload loses it. Put it in the
  settings or the hash next to `xs`/`ys`. Also the strips' SVG/PNG export, already planned.

### Review of #104 (A's week-3 follow-ups, `b3dfd2c`)
- Asked for by the owner via A. Written up in `B-reviews.md`: approve. Ran it detached: 456 unit tests
  with the data, 30 e2e passed in WebKit. The pool cap (my file) is correct. One nit: `drop` could
  count a spare twice if both its error events fired. Records now go on `b-week6-records` (off
  `master`), because `u3-slicer` is merged. My log commit `22cac93` is carried over.

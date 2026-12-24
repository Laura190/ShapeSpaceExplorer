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

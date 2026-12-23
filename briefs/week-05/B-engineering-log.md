# Week 5 engineering log: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B. **Started:** 2026-12-23.
- **Brief:** `briefs/week-05/B-frontend-developer.md`. Worktree: `.claude/worktrees/b-frontend`.

## 2026-12-23: E7 slicer strip and square averages (branch `e7-slicer-averages`)

- **Branch:** created from `origin/master` at `ff1792d` (#79), checked with `git branch --show-current` (review problem 4).
- **Split with A**, agreed by message before I wrote any code, so neither of us edits the other's files:
  - B: `validate/averages.ts` defines `AVERAGE_TOLERANCE = 1e-5`, `AverageSet`, `Averager` (sets in, means out), `perSetAverager` (one `streamShapeMean` per set), and `runSlicerAverageCases`. `cli.node.ts` builds the pool, the layout and the averager.
  - A: index-set, group and FFT cases in a new `validate/golden-averages.ts`, using the same `Averager`. It replaces the skip `averages.index_sets_groups_fft` in `cases.ts` with a single call.
  - A's one-pass version will be `streamShapeMeans(pool, source, layout, sets: {reference: ComplexArray; indices}[], options)` in `stream-mean.ts`, bit-identical per set to `streamShapeMean`. When it merges: add a second `Averager` on it (read each reference once with `readOutline`, cached per index) and a test that both give identical bits.
- **What the cases do:**
  - each strip's and square's shapes are averaged with E5, against the slice's golden reference, and compared with the golden `mean`, relative to its largest |value|;
  - then `slicerDisplay` runs on **our** mean: `normalised` and `display` are compared for strips, `normalised` for squares;
  - an empty square must give an empty mean;
  - a golden slice that is missing, repeated or out of range fails the case, as in `cases.ts`;
  - the report names the worst slice or square, and every skipped one.
- **Workers in Node:** `workers/in-process-worker.ts` (`InProcessWorker`, `inProcessPool`) runs the real worker runtime on the calling thread and moves buffers with `structuredClone`. It is the pattern of A's `InProcessWorker` in `stream-mean.test.ts`, made shared. A's test is left as it is (A's file).
- **Fixture: a deviation from the brief.** The committed outlines covered no non-empty slice or square:
  - `bam-exp1` has 565 shapes, but every slice and every non-empty square misses some of its members;
  - `exp1-subset`'s 132 shapes are numbered differently from Experiment 1.

  So `make_golden_fixture.py` now also writes `golden-exp1/slicer_outlines.f32` and `.json`. They hold the bundle's Float32 outlines of every strip and square of 64 shapes or fewer, and their references: y1 and squares (1,2), (1,3), (1,4), (2,1), (2,4), (2,5) and (3,5), 135 shapes, 552,960 bytes. With the two empty squares, CI checks 1 strip and 9 squares. Regenerating left the other four fixture files byte-identical. Brief and fixture README updated.
- **Results:**
  - `npm run validate` on `bundles/exp1` with the golden file and the client's CSV: **26 passed, 0 failed, 1 skipped** (A's half), 2.2 s. Every strip and square is checked.

    | Case | Largest error | Where |
    |---|---|---|
    | `averages.slicer.x` | 3.3e-9 | x5 |
    | `averages.slicer.x.display` | 3.3e-9 | x5 |
    | `averages.slicer.y` | 1.0e-8 | y1 |
    | `averages.slicer.y.display` | 1.3e-8 | y1 |
    | `averages.slicer.squares` | 5.1e-8 | square (2,1) |
    | `averages.slicer.squares.display` | 4.8e-8 | square (2,1) |

    The gate is 1e-5, so the worst case is about 200× inside it. The error comes from the bundle's Float32 outlines: A measured the same range for E4, 3e-9 to 1e-8. Square (2,1) has a single shape, so nothing averages its rounding away.
  - Fixture: 24 passed, 3 skipped (x strips, x display, A's half), 0.5 s.
- **Tests:**
  - `averages.test.ts` (8, one of them needing `SSE_EXAMPLE_DATA`): the fixture passes and names its skips; a mean 1e-4 off fails, with y1 named; an empty square given a mean fails; a golden file missing a slice fails. `perSetAverager` agrees with one running `ShapeMeanAccumulator` to 1e-13, and gives identical bits for pool sizes 1-4, windows 1 and 6, and both read rules. It rejects on a cancel.
  - `cases.test.ts`: the new counts, and exit 3 when averaging crashes.
  - 315 tests pass with the example data. Typecheck and lint clean; `ruff check` clean on the script.
- **CI:** the existing `validate --fixture` step now runs the averages too; only its comment changed. Required check names unchanged.
- **Plan:** E7 row updated (§6).
- **One fixture layout for both outline files (A's request):** `fixtureOutlines` in `cli.node.ts` (exported; the tests use it too) roots one `FsSource` at `web/fixtures` with two chunks: `golden-exp1/slicer_outlines.f32` and, if present, `bam-exp1/outlines.f32` (565 shapes). A shape in both is read from the first. A's index-set runner goes beside `averageCases()` and needs nothing else. Fixture results unchanged (24 passed, 3 skipped).
- **Waiting on `e5-many` (A):** once it is on `master`, `cli.node.ts` uses `inProcessPool(ENGINE_TASKS)`, and a second `Averager` over `streamShapeMeans` gets a test of identical bits against `perSetAverager`. A asked not to stack E7 on it.
- **Week 4 housekeeping:** added to `briefs/week-04/B-engineering-log.md` in this commit, as the project owner asked: the #68 and #73 merges, and A's notes on `readOutlineLayout` and on `RestartCoalescer` for U3.

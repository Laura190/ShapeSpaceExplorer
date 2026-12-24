# Week 5 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-23.
- **Brief:** `briefs/week-05/A-tech-lead.md`. Worktree `.claude/worktrees/a-week5`, branch `a-week5`, from `master` `ff1792d`.

## 2026-12-23, day 1: records

- **The briefs PR (item 2):** #79 (`week-05-briefs`) merged as `ff1792d`, before this week's other PRs. That brings the week-4 briefs and the X0 outcome table to `master`. This worktree starts from it.
- **Plan §9.1 (item 3):** the rows on `master` now match the week-4 review: U1 goes to B in week 5, and A starts U2 in week 6. I agree, so no change.
- **The M2 date (item 1) and the client's folder check (item 5):** asked the project owner. The answers go here and into Q12.
- **#56, TypeScript 7 (item 4).** Checked on a scratch copy of #56's `web/viewer` (head `c2c7e7f`, which is behind `master`: it merged up to #72), with that branch's `web/fixtures` and `web/schema`. The copy was deleted afterwards (156 MB).
  - **What breaks: only `npm ci`.** typescript-eslint 8.76.0 takes TypeScript only below 6.1, so npm refuses the tree (ERESOLVE). That's the same finding as week 3.
  - **With ESLint, `@eslint/js` and typescript-eslint removed, and oxlint 1.99.0 and `oxlint-tsgolint` added:** the install works.
    - TypeScript 7.1.2 with `@types/node` 26: all three `tsc --noEmit` projects are clean.
    - `vite build` is clean.
    - 247 tests pass, 1 skipped.
    - `oxlint --type-aware` on `src`, `scripts`, `tests` and the config files gives 2 warnings and no errors, both `require-array-sort-compare` in `src/data/outline-cache.test.ts` (lines 142 and 231).
  - **A decision that was lost.** On 2026-12-23 the project owner decided, on my proposal, that lint moves from ESLint + typescript-eslint to oxlint + `oxlint-tsgolint` with TypeScript 7, keeping `@types/node` at 24 to match `.nvmrc`, and that #56 then closes. That decision was recorded only in the week-3 log on `a-week3-docs` (`129d040`), which never merged. So neither the week-4 nor the week-5 brief carries the work, and `master` still lints with ESLint. I nearly ran the #56 check through ESLint again before the project owner caught it. This is the same failure as the week-4 review's problem 1 (records left on a branch that never merges). Asked the project owner which week the move goes into. #56 stays blocked until then.
- **B's E7 plan (message from B):** agreed. B owns `src/validate/averages.ts` (with `AVERAGE_TOLERANCE`, `AverageSet`, `Averager`, `perSetAverager`) and the pool plumbing in `cli.node.ts`. In `cases.ts`, B exports `relErr` and renames the averages skip. My index-set, group and FFT cases go in a new `src/validate/golden-averages.ts`. I gave B the many-accumulator signature to code against:
  `streamShapeMeans(pool, source, layout, sets: readonly { reference: ComplexArray; indices: ArrayLike<number> }[], options?): Promise<StreamResult[]>`, in `stream-mean.ts`, with one result per set in set order, each bit-identical to `streamShapeMean` on that set.
- **Tooling note:** in the sandbox, `npm ci` fails with ENOENT and "corrupted" tarballs, because `~/.npm` isn't writable there. Run installs outside the sandbox.
- **The project owner's answers (later on day 1):**
  - The M2 sign-off is on **day 4**. That's in Q12 and the brief.
  - The client sent no other browser results, so Edge and Safari wait for R4.
  - The oxlint move is done **this week, after E5**, so B isn't waiting on E5's many-accumulator function. #56 closes after it. Written into plan §9.1 (week-5 row and a dated note), the F2 row, and the brief (day-1 item 6, and the end-of-week list).
- **Tooling note:** `gh` keeps its token in the keyring now, which the sandbox can't reach, so `gh` runs outside the sandbox.

## 2026-12-23, E5: many sets in one pass, and the slot-read cap

Branch `e5-many` (`e12281b`), from `master` `ff1792d`. Worktree `.claude/worktrees/a-week5-e5`.

- **`streamShapeMeans(pool, source, layout, sets, options)`** in `stream-mean.ts`, where each set is `{ reference, indices }`.
  - `planSetChunks` groups all the sets by chunk. Each chunk is read once, by X0 decision 3's rule applied to the union of the sets' slots, and goes to one `shapemean-chunk` job. The job sums each set with shapes in that chunk against the set's own reference.
  - Each set's sums are merged in chunk order, so every result is **bit-identical** to `streamShapeMean` on that set alone. That's tested across pool sizes and windows, on the CI fixture (three sets), and on Experiment 1 (all five golden sets).
  - Sets can share one reference object, which is then converted once and sent once per job.
  - `streamShapeMean` is now the one-set case. `StreamResult.chunks` is per set; `bytesRead` is the whole call's.
  - **Experiment 1, the five golden sets in one pass:** 30.6 MiB read, against 90.9 MiB one set at a time. That's 782 ms with in-process workers in Node, which is only a rough guide.
- **The worker task** keeps its name `shapemean-chunk`, so code that registers it by name keeps working. Its payload is now `{ bytes, references, groups }`, and it returns one state per group.
  - The engine's task table moved to `src/engine/engine-tasks.ts` (`ENGINE_TASKS`), and `engine.worker.ts` only serves it. In-process workers (tests, and B's Node harness) serve the same table, so they can't drift from the real worker.
- **Slot reads:** runs of neighbouring slots are read as one range, and at most `slotReads` reads per chunk are in flight (default `SLOT_READS = 8`; it was up to 31).
  - **Measured on Experiment 3** (37,818 shapes, 37 chunks): 600 random shapes, which is 592 runs across all 37 chunks. Node `FsSource`, warm disk cache, three repeats:

    | Cap | 1 | 2 | 4 | 8 | 16 | 32 |
    |---|---|---|---|---|---|---|
    | ms | 44-63 | 32-36 | 29-31 | 26-32 | 25-27 | 24-26 |

  - 8 is within about 15% of the best, with a quarter of the reads open at once. The browser's File System Access reads may behave differently. I'll check that with the Experiment 3 heap profile, and change the default if it does.
- **Checks:** typecheck and lint clean; 316 tests pass with the example data; the build bundles the task table into `engine.worker` (5.0 kB).
- **Told B** (cross-session): the function and its result fields; `ENGINE_TASKS` for B's `inProcessPool`; and, for the fixture, one merged layout of B's slicer outlines plus bam-exp1's, so my runner only sits beside `averageCases()`.
- **Still to do for E5:** the fixed-seed sampled mode; the Experiment 3 run in real Web Workers with the heap profile. Then the PR.

## 2026-12-23, review: B's U1 store design note

Read in full from `u1-app-shell` (`700fd0a`), `briefs/week-05/B-engineering-log.md`, section "U1 store design note". **Approved**, with answers and changes sent to B by message. B records them in their log.

- **Decisions for U2 (mine):**
  - A filter changes what is shown and keeps the selection. U2's average, overlay and CSV export use the selected shapes that are visible, and the status shows how many selected shapes are hidden by filters. `selectedVisible` becomes a sorted index array, memoised per selection version and filters.
  - The camera is in the hash, as `cam=x,y,zoom`, with `ax=` reserved for the scatter's axes.
  - A hash without `b` applies, except the settings tied to a dataset (`cam`, and feature names this bundle lacks).
- **Changes asked of B:**
  - say whether the plan's "cluster" filter is the same as groups;
  - freeze only the selection's wrapper (freezing a non-empty typed array throws), and check by checksum in development;
  - one `version` counter for the whole session, not reset per bundle;
  - hidden views never resize their canvas to 0×0, and redraw when shown;
  - check `crypto.subtle`, the directory picker and IndexedDB in file:// mode, with a non-cryptographic fallback for `b`;
  - write down that recent folders are keyed by dataset;
  - write down that store selections are summed in index order, while E7's golden sets keep MATLAB's order.
- **Merge order with B:** E7 (`e7-slicer-averages`) merges first. `e5-many` follows, and B then adds `ENGINE_TASKS` and the `streamShapeMeans` averager. No stacking. B's fixture now has one layout for both outline files (`fixtureOutlines` in `cli.node.ts`, `b836ccd`), so my E7 runner sits beside `averageCases()`.

## 2026-12-23, E5: the fixed-seed sampled mode

`e5-many` (`57c50f4`).

- **The rule** (now in the plan's E5 row): with `sample: { max, seed }`, a set of more than `max` shapes is averaged over a sample of exactly `max`; smaller sets stay exact.
  - The sample is a partial Fisher–Yates shuffle of the set's **positions**, so a shape selected twice can be drawn twice, as repeats count in `shapemean`.
  - It is driven by **Mulberry32** (Tommy Ettinger, public domain) from the seed, which defaults to **1**, and put back in selection order before planning, so the pool can't change it.
  - Results record `sampled: { of, generator: 'mulberry32', seed }`. R1 picks `max` and shows "approximate (N of M)".
- **Mulberry32 checked independently:** its first three numbers for seed 1 (0.6270739405881613, 0.002735721180215478, 0.5274470399599522) match the reference C algorithm, re-written in Python with explicit 32-bit arithmetic. The test pins them.
- **Sampled against exact** (all shapes, reference = middle index, seeds 1-5, Node, in-process workers, pool of 4):

  | Bundle | Sample | Relative error vs exact | Time | Read |
  |---|---|---|---|---|
  | Exp 1 (7,845) | exact | | 518 ms | 30.6 MiB |
  | Exp 1 | 500 | 1.2e-2 to 2.4e-2 | 48 ms | 29.7 MiB |
  | Exp 1 | 2,000 | 4.9e-3 to 8.7e-3 | 140 ms | 30.5 MiB |
  | Exp 3 (37,818) | exact | | 2,342 ms | 147.7 MiB |
  | Exp 3 | 500 | 9.0e-3 to 1.5e-2 | 86 ms | 2.0 MiB |
  | Exp 3 | 2,000 | 3.1e-3 to 1.3e-2 | 191 ms | 142.9 MiB |
  | Exp 3 | 10,000 | 1.9e-3 to 2.9e-3 | 676 ms | 147.0 MiB |

  - The error falls roughly as 1/√N, and is always far outside the §7.2 gate (1e-5). So a sampled average must always be labelled approximate, which is what the plan says. I put the figures in the E5 row for R1 and the client.
  - **Correction to the plan (D6):** sampling does not bound reads on local data. A random sample of 2,000 puts about 54 shapes in each 1,024-slot chunk, over the 32-per-1,024 threshold, so each chunk is read whole. It bounds the alignment work and the time instead. Written into `WEB_VIEWER_PLAN.md` D6, with a note for Phase 2b (draw whole chunks or slot runs to bound a download).
- **Tests:**
  - the generator, against the reference numbers;
  - the sample is fixed by its seed, kept in selection order, and drawn by position, with every position about equally often over 2,000 seeds;
  - a sampled set gives the same bits as its sample streamed exactly, whatever the pool;
  - the result records the default seed, and a bad `max` or `seed` is refused before any read;
  - with the example data, Experiment 1 sampled at 2,000 is between the gate and 2e-2 of exact.
- **Mutation checks:** dropping the sort back into selection order fails 1 test, and so does ignoring the given seed.
- **Checks:** typecheck and lint clean. 322 tests pass with the example data; without it, 317 pass and 5 skip. The build is clean.
- **Left for E5:** the Experiment 3 run in real Web Workers in the browser, with the heap profile; then the PR.

## 2026-12-23, E5 "done when": Experiment 3 in Chromium's Web Workers, and the heap profile

`e5-many` (`40c22e0`).

- **Browser:** Playwright's Chromium (Chrome for Testing 161.0.8219.4, for `@playwright/test` 1.66.1) was downloaded to `~/.cache/ms-playwright` with the project owner's OK (723 MB, with the headless shell and FFmpeg), shared with B for U1's e2e tests, and deleted the same day once we were both done. Disk: 3.7 GB free afterwards.
- **How it runs:**
  - `check-average.html` (new, in the build) opens a bundle from a `webkitdirectory` input, with lazy `File.slice` reads, and averages it through a pool of real engine workers (`createEngineWorker`, 3 here: `hardwareConcurrency − 1` on 4 processors).
  - `e2e/e5-heap-profile.spec.ts` (needs `SSE_EXP3_BUNDLE`; Chromium on Linux) samples every 50 ms: the resident memory of Chromium's renderer process (from `/proc`; that covers the page, its workers, and the chunk buffers they hold off the JS heap), and the page's JS heap (CDP `Performance.getMetrics`).
  - It runs selections of 1,000 to 37,818 shapes spread evenly over the indices, then all shapes three times on one pool. It writes JSON, SVG and PNG, and the chart is in `briefs/week-05/e5-heap-profile/` for the PR.
- **Results** (third run; the three runs agree within a few MiB):

  | Shapes | Time | Read (of 147.7 MiB) | Peak renderer above baseline | Page JS heap | Outlines of the selection |
  |---|---|---|---|---|---|
  | 1,000 | 0.25 s | 37.1 MiB | +61 MiB | +1.5 MiB | 4 MiB |
  | 5,000 | 0.26 s | 146.1 MiB | +134 MiB | +0.5 MiB | 20 MiB |
  | 10,000 | 0.33 s | 147.1 MiB | +157 MiB | +0.5 MiB | 39 MiB |
  | 20,000 | 0.52 s | 147.5 MiB | +158 MiB | +0.9 MiB | 78 MiB |
  | **37,818 (all)** | **0.82 s** | **147.7 MiB** (each chunk once, whole) | **+159 MiB** | +1.6 MiB | 148 MiB |
  | 37,818 × 3 passes | 2.29 s | 443.2 MiB | +212 MiB | +2.1 MiB | |

- **What it means, honestly:**
  - The page's heap is flat, because the chunk bytes are moved to the workers.
  - The renderer's memory follows the bytes read until V8 first collects the finished chunk buffers. Each worker frees them only at its next collection, so the first pass climbs to about +160 MiB, roughly the size of Experiment 3's outlines, which is a coincidence of size.
  - The three-pass run tells this apart from a leak. After 443 MiB read, the peak was +212 MiB, then memory saw-toothed between +22 and +75 MiB for the rest of the run (median +60 MiB over its second half). Memory is **bounded**, and grows neither with the selection nor with the bytes read. The design's own working set is about 20 MiB: the window of 5 chunks × 4 MiB.
  - My first assertion, "peak under half the outlines", failed for that reason, so the spec now asserts what was shown:
    - the page heap stays under 16 MiB;
    - three passes peak below 0.6 × their bytes read (a leak would be 1×; measured 0.46);
    - the median after the first collection is under 0.75 × the outlines (measured 60 of 111 MiB).
  - On a machine short of memory, V8 collects earlier under memory pressure. R1's 4 GB-machine check will show that.
  - A truly flat peak would need the reads to reuse buffers (a BYOB stream reader into a pool of buffers) instead of allocating one per chunk. That's not needed for Release 1; noted for R1 and the week-10 performance pass.
- **Browser against Node:** the browser's all-shape average matches Node's (same reference, shape 18,909) to within 5.6e-17, with 307 of 512 points bit-identical. Not all bits match because Chromium 161's V8 and Node 24's V8 give different last bits for `Math.cos`, `sin`, `atan2`, `exp` and `log` (115 to 686 of 4,096 probe values each; `sqrt`, `hypot` and `pow` agree). So "bit-identical" holds within one engine, whatever the pool size, as E5 promises; across engines, expect differences in the last bit, far inside the gate.
- **Checks:** typecheck and lint clean; 322 unit tests pass with the example data; the whole Chromium e2e suite gives 18 passed and 6 skipped (the real-data ones, apart from this spec run on its own).
- **E5 is ready for its PR,** after E7 merges (agreed order). PR text, in short:
  - many sets in one pass;
  - slot reads in runs, capped at 8;
  - the sampled mode;
  - the Experiment 3 profile (attach `briefs/week-05/e5-heap-profile/e5-heap-profile.png`).

## 2026-12-23, review: B's #80 (E7 slicer averages) and #81 (U1 app shell)

The project owner asked through B ("ask A to auto fix and review both"). Under the standing rule, I committed the fixes locally for the project owner to push. Neither PR had commits from anyone but B.

- **CI:** 11 of 12 checks pass on both, including WebKit on #81 (B's picture comparisons hold in Firefox and WebKit). macOS (not required) was still queued on both when I stopped, so it is not yet read. No CI failure to fix.
- **#80, run locally at `b836ccd`:** 315 unit tests pass with the data. `npm run validate` on Experiment 1 gives 26 passed and 1 skipped (my half): all 30 slicer cases pass, worst 5.1e-8 (sq(2,1)), matching B's figures.
- **Fixes, branch `a-fix-80` (`d02e008`, on `b836ccd`):**
  1. **Bug:** `worst()` in `averages.ts` kept the largest error with `>`, which is false for NaN. `relErr` returns NaN when our mean holds a NaN, so such a strip or square **passed**. A NaN now counts as Infinity. A new test puts a NaN in y1's mean; it failed before the fix ("expected 'pass' to be 'fail'") and fails again if the fix is reverted.
  2. **Gap:** nothing checked `slicer_outlines.f32` against the bundle (`golden.test.ts` checks only the golden fixture), so a stale fixture would have passed quietly. With `SSE_EXAMPLE_DATA`, it is now compared outline by outline, byte for byte. A one-byte corruption is caught.
  3. The no-outlines skips report `AVERAGE_TOLERANCE`, not 0.
- **#81, my error, branch `a-fix-81` (`a49ef3a`, on `1460120`, with `a-fix-80` merged as `aeaf7d1`):** I had asked for the camera centre "in data units, to 4 significant figures". At a 1,000× zoom, a centre near 100 then moves by up to 0.05 in a view 0.2 wide.
  - `Camera` is now the centre in the scatter's normalised coordinates (the data box mapped to [-1, 1] by `normalisePositions`, which regl-scatterplot's camera uses), written to 3 + ⌈log₁₀ zoom⌉ decimals. That keeps it within 1/2,000 of the view at any zoom.
  - A test covers zooms from 1 to 123,456; the old rule fails it. This is U2's contract for `cam`.
- **Read and found right in #81:**
  - the store: opening and aborting, the batch on open, filters and `selectedVisible`, groups dropping the group filter;
  - hash sync: the first `replaceState` and the effect don't fight;
  - selection: sorting, de-duplication, and validating the original values;
  - recent folders: the permission request after an `await` is fine, because user activation lasts a few seconds;
  - tabs, the keyboard, and the selection line;
  - the Scatter changes, already approved.
  - Notes needing no change: a feature name with a comma would break `ax`; the FNV fallback key never matches a SHA key (harmless in a secure context).
- **Checks:** `a-fix-80`: 317 unit tests and the fixture validation (24 passed, 3 skipped). `a-fix-81`: 348 unit tests. Typecheck, lint and build are clean on both. e2e was not rerun (Chromium deleted; no e2e test touches the camera).
- **To land:** the project owner pushes `a-fix-80` to `e7-slicer-averages` and `a-fix-81` to `u1-app-shell`. Both are fast-forwards of B's heads. Told B.

## 2026-12-23, E5 PR opened: #82

#80 merged as `04be9e5`. I rebased `e5-many` onto it with no conflicts, then reran everything on the combined code:
- typecheck and lint clean;
- 333 unit tests pass with the example data; 326 pass and 7 skip without it;
- build clean;
- B's harness through the new worker payload: Experiment 1 gives 26 passed and 1 skipped; the fixture gives 24 passed and 3 skipped.

The project owner asked for the PR, so I pushed `e5-many` (`64dec85`) and opened #82, with the heap-profile chart in the description. Told B; their one-pass Averager follows once #82 merges. The `.git/config.lock` placeholder in the main repo is gone.

## 2026-12-23, E7, my half: index-set and group means, FFT fields (branch `e7-sets-groups-fft`, `505f2d3`)

- **Branch:** from `origin/master` at `efb0c43` (#80 and #81 merged). It does not need E5's one-pass function: it uses B's `Averager` interface, in one call for every set, so B's one-pass Averager (after #82) speeds it up with no change here.
- **`validate/golden-averages.ts`, `runGoldenAverageCases`:**
  - `averages.index_set.<name>` for the five golden sets: shapes in the golden order, aligned to the golden reference, against the golden `mean`, within the gate;
  - `averages.group.<name>`, paired by name: members by U6's rule, against the golden reference and `mean`;
  - `fft.from_coords`: `bamFields` on the golden `coords_comp`, within 1e-12;
  - `fft.from_outlines`: `bamFields` on the bundle's Float32 outlines, within the gate;
  - `fft.matlab_stored`: MATLAB's stored fields against its own computed ones, within 1e-12.
  - A golden file without the means or the FFT section fails, rather than passing empty.
- **Deviation from the brief:** the brief named `cases.ts`, but the cases need outlines, so they run from `cli.node.ts` after B's slicer cases, on the same pool. I removed the skip from `cases.ts` (the agreed "single call"), and added the `fft` types and the `'fft'` kind there.
- **Fixture:** the golden subset now keeps the `fft` section (+478 KB, 1.41 MB in all; the limit is 5 MB). `make_golden_fixture.py` was changed and rerun; the other fixture files and sections came out byte-identical. In fixture mode, the three small sets and the FFT shapes come from E4's `bam-exp1/outlines.f32`.
- **Results, Experiment 1 bundle (with B's cases and `--group-csv`): 36 passed, 0 failed, 0 skipped, 3.7 s.** That's the E7 "done when".

  | Case | Largest error | Limit |
  |---|---|---|
  | index sets: first_50, stack_1, random_500, siKif1C_stacks_1_45, all | 9.4e-9, 8.8e-9, 3.0e-9, 8.1e-10, 1.3e-9 | 1e-5 |
  | groups: siKif1C, siControl | 8.1e-10, 1.3e-9 | 1e-5 |
  | fft.from_coords | 1.8e-15 (shape 8) | 1e-12 |
  | fft.from_outlines | 3.8e-9 (shape 1) | 1e-5 |
  | fft.matlab_stored | 1.8e-15 (shape 8) | 1e-12 |

  Fixture: 30 passed, 0 failed, 6 skipped. The skips are B's x strips and large squares (2), my two large sets and both groups.
- **Checks:** typecheck and lint clean; 353 unit tests pass with the data, 347 pass and 6 skip without it; build clean; file sizes within the limit. Mutation checks: dropping `fft_flip` from the comparison, and a 0-based/1-based index mix-up, are each caught.
- **To do:** C reviews (brief). The project owner pushes the branch.
- **C's review (same day):** the comparisons are right; C checked them against `export_golden.m`, including `fft_flip` as a reversal rather than a circular flip, and the relative-error measures. Fixed in `e7-sets-groups-fft` `630e96f`:
  - **a real bug:** `fft.matlab_stored` crashed when the `.mat` file has no stored fields (`stored_* = []`), as on Experiment 3. It now skips with the reason;
  - a group whose stacks differ from the golden file's fails and says why;
  - the group details give our count and the golden one; the details say "largest component".
  - C's optional point (a one-line list of the fixture's skips) was not done: each skip's own line already names it.
  - After the fixes: Experiment 1 gives 36 passed, 0 skipped; the fixture 30 passed, 6 skipped; 355 unit tests pass. C needs no re-review.

## 2026-12-23, review: B's #87 (U6 group editor and legend) and #88 (one-pass Averager)

The project owner asked through B ("auto fix and review both"). Under the standing rule, I committed fixes locally for the project owner to push.
- **CI:** 11 of 12 pass on both; macOS (not required) was still queued. B's new `e2e/group-editor.spec.ts` passed first time on all three browsers. No CI failure to fix.
- **#88:** right as written. `c6247cb` takes my `sample` nit. I also checked it merged with master `be21687`: 367 tests pass, and the Experiment 1 errors are unchanged.
- **#87, fixes on `a-fix-87` (`ad04da0`, a fast-forward of `40ebcc4`):**
  1. `pointColouring` read all of `settings`, so every setting change rebuilt it and redrew every point. That would happen on each pan frame once U2 writes the camera. It now reads a computed `colourBy` kind. A test fails without the fix.
  2. Scatter: a colouring that changed during the first draw was lost. The first draw now recolours when it finishes. The aria-label now follows the colouring.
  3. The export's blob URL is revoked after 10 s instead of at once (Safari and older Firefox).
- **Read and found right:**
  - the `jet` port (against `jet.m`), and the flip and dimming;
  - last-group-wins painting;
  - the editor model and its per-field problems;
  - apply, save and forget;
  - the legend;
  - the dialog's accessibility.
- **Two notes for B, needing no change:** "Forget" is disabled after Save then Apply; colour=group with no groups left.
- **Checks:** 357 tests pass and 5 skip without the data; typecheck, lint and build clean. e2e was not run locally; CI covers the Scatter change.

## 2026-12-23, the oxlint switch (branch `f2-oxlint`, `c5208ff`, from master `2f071d6`)

- `.oxlintrc.json` lists exactly the 92 rules ESLint ran (`@eslint/js` recommended plus `recommendedTypeChecked`), taken from the installed configs with a script:
  - 91 map, 23 of them type-aware; typescript-eslint's three extension rules become oxlint's base rules;
  - `no-octal` is missing from oxlint, which loses nothing (a syntax error in ES modules);
  - no category is on, so new oxlint releases add no rules by themselves;
  - `.js` and `.mjs` files get no type-aware rules.
- TypeScript 7.1.2; `@types/node` kept at 24 (`.nvmrc`), and `dependabot.yml` ignores its major updates.
- The licence report: 135 packages, all allowed. The two BlueOak exceptions (ESLint only) are removed.
- Docs: `web/README.md`, the ajv note in `BUNDLE_FORMAT.md`, and the `vite.config.ts` comment reworded (the viewer is served; it's the data that's opened from a folder).
- **Checks:** tsc 7 clean; lint clean, and a planted file was caught on every line, type-aware rules included; 364 unit tests pass with the data (357 + 7 skipped without); build clean; licence report, tools pytest (45) and file sizes pass.
- **Pushed `f2-oxlint`** at the project owner's request. Auto mode's classifier blocked `gh pr create` twice, once with "Closes #56" in the body and once without. So the PR and the closing of #56 wait for the project owner.
- **Then (2026-12-23):** the project owner approved, so I opened #90, and closed #56 with a comment pointing to it. Auto-fix is on for #90. Its CI:
  - The Windows executables job failed its Python licence report on `argcomplete` and `colorama`. That was not #90's doing: #90 changed the licence policy, so the job ran, and the branch predated C's entries for those two (#89). I merged master in (`b7c2424`).
  - WebKit failed twice. The first was B's lasso test, which also failed on master `4bc87fc`. B found the cause (regl-scatterplot keeps one lasso point per 10 ms) and fixed it in #92, now merged. The second was the WebKit install timing out three times. Both were rerun and passed.
  - A macOS executables job hung for 15 minutes and was cancelled with no log; the rerun is in progress. #87's cancelled macOS job was rerun the same way.
- #87 and #88 conflicted with master after #86. B resolved both (#88: `cli.node.ts` takes ENGINE_TASKS and `onePassAverager`, and keeps my golden cases). I checked #88's `cli.node.ts`. The project owner pushed both, and both merged.

## 2026-12-24, the M2 sign-off page

- Wrote `briefs/week-05/M2-sign-off.md` for the client, in plain words: a summary of the Experiment 1 checks, the Experiment 3 speed and memory, what's not checked yet and when, the MATLAB version (R2024a, 24.1.0.2537033), and the ask. The appendix lists all 36 checks.
- **Fresh run for it:** on master `9d9c723` (#86, #87, #88 and #92 merged) plus #90, the Experiment 1 bundle with `--group-csv` gives **36 passed, 0 failed, 0 skipped**, in 3.2 s. The numbers are the same as E7's run; B's one-pass Averager changes none of them.
- **Worded honestly:**
  - Experiment 3's memory is called "bounded", not "flat". The client's brief said flat, but the profile rises about 160 MB on the first pass and then stays bounded.
  - The 36 checks run the engine's code in Node, not in a browser.
  - Experiment 3 has no MATLAB averages, so it is checked for speed and memory only.
  - The 4 GB machine and Firefox and Safari timings wait for R4.
  - Sampled averages above an R1-chosen size are labelled approximate, and the size goes to the client in week 9.
- **Next:** the meeting (day 4); record the outcome in the plan (§6 M2 heading, Q12) and here. Any fix goes into week 6 ahead of U2.
- **Added at the project owner's request: one average beside MATLAB's** (`briefs/week-05/m2-average-vs-matlab/`). It shows the index set `all` (7,845 shapes, aligned to shape 4421), our engine's `onePassAverager` on the Experiment 1 bundle against `golden_exp1.json`'s mean, through the harness's own `readInputs`. The relative error is 1.3e-9, the same as the report. Panel A overlays the two outlines; panel B plots the per-point error on a log scale against the 1e-5 limit (largest at point 220, a single-point spike; median 5.9e-10). The SVG is written by `figure.py` from `mean_all.json`, with no plotting library (the venv has none), and was checked by eye in the browser pane.

## 2026-12-24, M2 signed off

- **The client signed the engine off** at the day-4 meeting (reported by the project owner), with nothing to fix. M2 is closed; week 6 starts U2 as planned, with no fix tasks ahead of it.
- Recorded in the plan: a note under the §6 M2 heading, Q12 closed, and an "Updated" line at the top.
- Still open, as the sign-off page says: tracks (U4, weeks 8-9); real Safari, a 4 GB machine and Firefox/Safari Experiment 3 timings (R4, week 10); the sampled-average size, for the client in week 9 (R1).

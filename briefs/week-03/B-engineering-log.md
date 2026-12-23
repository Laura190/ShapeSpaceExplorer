# Week 3 engineering log: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B. **Started:** 2026-12-22.
- **Brief:** `briefs/week-03/B-frontend-developer.md` (branch `week-03-briefs`).

## Changes to the brief or plan

| Date | Change | Who decided | Where recorded |
|---|---|---|---|
| 2026-12-22 | **The pool keeps spares back until every slot's worker is ready, and uses a ready spare first.** Without this, a second cancel straight after the first had a median "freed" time of 89-125 ms in Chromium (2 of 3 runs over 100 ms): the replacement spares were still loading while 3 new spares started beside them. | B (the brief says "fix anything that misses the 100 ms median") | `src/workers/pool.ts`, plan E3 row |
| 2026-12-22 | **The pool-of-8 target is checked only with 9 or more logical processors.** On this 4-core machine, Chromium's median was 85-130 ms in half the runs, with the old and the new pool alike. The cause is 16+ threads on 4 cores, not the pool. The app runs 8 workers only with 9+ processors (`defaultPoolSize`). The numbers are still measured, logged and attached on every machine. | B; **agreed by the project owner on 2026-12-23** | `e2e/check-workers.spec.ts`, plan E3 row |
| 2026-12-23 | **Cancels on one pool are at least 100 ms apart; E5 and U3 coalesce restarts to keep to this.** A's review of #43 found the second-cancel test flaky. With no gap and CI's settings (three browsers, two Playwright workers, no retries), Chromium missed 100 ms in 4 of 10 runs. The project owner chose this rule over two spares per slot, which also passed but needs 3 × size threads. | Project owner, 2026-12-23 | plan E3 row; `e2e/check-workers.spec.ts` |
| 2026-12-23 | **Playwright runs one test at a time in CI, and the timing tests get no retries.** Retries hid failures (A's review). With two workers, the other browsers' timing tests overlapped and still pushed Chromium over 100 ms in 1 of 10 runs, even with the 100 ms gap. The full e2e suite takes 35 s instead of 24 s. | B | `playwright.config.ts`, plan E3 row |
| 2026-12-23 | **The pool of 8 below 9 processors: median rejection checked.** A asked to check every rejection on every machine. On 4 cores, Firefox's slowest rejection was 97 ms alone and 103 ms last week, so that would flake; the median was at most 66 ms in 60 runs. | B | `e2e/check-workers.spec.ts`, plan E3 row |
| 2026-12-23 | **E6 code is in `web/viewer/src/engine/`**, the brief's default. A's E1 is not written yet, so there was nothing to agree with A on day 1. The functions are pure and import nothing from E1, so they can move. **Tell A.** | B | Plan E6 row |
| 2026-12-23 | **The E6 branch (`e6-reference-rules`) is stacked on `e3-followup`.** Both add to this log, and E6's timing test goes in the E3 check page and spec. Merge `e3-followup` first. | B | This log |

## Set-up (2026-12-22)

- Worktree `.claude/worktrees/b-frontend`, branch `e3-followup` from `master` `b4496ff`; rebased onto `master` `5e65fc0` (the week-3 briefs) on 2026-12-23 before pushing.
- The worktree's `node_modules` predated V1 (no Preact). `npm ci` failed in the sandbox because it could not write `~/.npm/_cacache`, so I ran `npm ci --cache <scratchpad>/npm-cache`.
- Playwright 1.66.1 browsers are in the session scratchpad (`PLAYWRIGHT_BROWSERS_PATH`), as in week 2. **Delete them at the end of the day** (about 1.1 GB; disk 6.1 GB free).
- The machine has 4 logical processors, so the default pool has 3 workers and 3 spares.

## 1. E3 follow-up (branch `e3-followup`)

### What was added

- `check-workers.ts`:
  - `measureSecondCancel(size?, spares?, delayMs?)`: cancels every worker, then at once fills the pool again and cancels a second time, while the spares started by the first cancel are still loading. It returns the second cancel's times and `gapMs`, the time between the two aborts.
  - `measureCancel(size)` can force a pool larger than the machine's default.
  - The warm-up now waits until every spare is ready (new `pool.readySpares`), not a fixed 250 ms.
- `check-workers.spec.ts`: two new tests, "a second cancel while the spares reload" and "a pool of 8" (forced). Each logs a line starting `E3 ` and attaches the timings.
- `pool.ts`:
  - `refillSpares` does nothing until every slot's worker has said "ready", and is called again on each "ready";
  - `takeSpare` prefers a ready spare;
  - `readySpares` getter.

  Unit tests: 24 (was 22), covering both rules; the existing spare tests now wait for "ready".

### Measurements (2026-12-22, Playwright 1.66.1, headless; Chromium 161, Firefox 162, WebKit 27.2)

Medians of five, in ms. "Freed" is from the abort until a new job on every slot has finished. "Rejected" is until every cancelled job has rejected. In the second-cancel case, the gap between the two aborts was 2-163 ms.

**Before the pool change** (`master`'s `pool.ts`; Chromium only, one engine at a time, 3 runs):

| Case | Freed, median per run |
|---|---|
| Second cancel | 125, 124, 89 (2 of 3 fail) |
| Pool of 8 | 30, 90, 94 |

With all three engines in parallel (Playwright's default), Chromium's second cancel had medians of 118 to 185 and Firefox's 56. WebKit was 10.

**After the change, the default config** (2 Playwright workers, engines in parallel, as in CI); all 30 e2e tests pass in both runs:

| Engine | Default pool, freed | Second cancel, freed | Pool of 8, freed | Pool of 8, worst rejected |
|---|---|---|---|---|
| Chromium | 7.5, 9 | 88.5, 66.7 | 196, 138 | 31, 24 |
| Firefox | 31, 16 | 47, 44 | 81, 66 | **103**, 83 |
| WebKit | 8, 8 | 14, 16 | 5, 13 | 20, 13 |

**After the change, one engine at a time** (`--workers 1`):

| Engine | Default pool | Second cancel | Pool of 8 |
|---|---|---|---|
| Chromium | 40.5 | 77 | 90 (other runs: 122, 55, 130, 116, 85) |
| Firefox | 13 | 34 | 60 |
| WebKit | 11 | 10 | 10 |

**How the second cancel depends on the gap** (a probe, not committed; median-ish of five; engines in parallel):

| Extra wait after the first cancel | Chromium | Firefox | WebKit |
|---|---|---|---|
| 0 ms | 29-152 | 92-273 | 8-29 |
| 100 ms | 2-96 | 6-31 | 4-13 |
| 250 ms | 1-7 | 3-20 | 2-7 |
| 500 ms | 1-10 | 4-20 | 1-15 |

Two spares per slot (`spares: 6`) also made Chromium's second cancel fast (1-7 ms after the first run), at the cost of 9 threads per pool. I didn't adopt this then; on 2026-12-23 the project owner chose a 100 ms gap between cancels instead (see "After A's review").

This probe ran with all three engines in parallel and five measurements per row, so it is rougher than the tables above; that is why its 0 ms row (Firefox 92-273) disagrees with the summary table (Firefox 44-47). The 10-run measurements below replace both.

### Conclusions

- **The second cancel passes in every engine**, but Chromium's margin is thin (medians 63-89 ms). ~~Back-to-back cancels within about 100 ms of each other are a test condition rather than something a person does.~~ *Corrected 2026-12-23 (A's review):* cancels mostly come from code, since E5 and E6 restart whenever the user drags the slicer or changes a selection, so back-to-back cancels are normal. See "After A's review" below. From 250 ms on, every engine frees its workers in under 20 ms.
- **A pool of 8 on 4 cores misses in Chromium** (medians up to 130 ms) with either pool version, and once in Firefox a cancelled job took 103 ms to reject. The cause is oversubscription: 8 spinning threads plus spares on 4 cores. It is not asserted below 9 processors (see the table at the top). A machine with 9+ cores is needed to check the real case; neither this machine nor CI's runners (4 vCPUs) have one.
- Starting spares only after the slots are ready also delays the first spares of a new pool by one worker start-up (15-60 ms). That doesn't matter in the app, where the pool is made long before the first cancel.

### After A's review (2026-12-23)

A reviewed PR #43 in `briefs/week-03/A-reviews.md` (PR #50). What changed:

1. **Second-cancel flakiness (A's finding 1).** Ten runs of the worker spec under CI's settings (`CI=1`: three browsers, two Playwright workers), with retries off for the timing tests. Medians of five, ms:

   | Case | Chromium | Firefox | WebKit |
   |---|---|---|---|
   | Second cancel, no gap, 2 workers | 43-147 (**7 of 10 over 100**) | 32-53 | 6-19 |
   | Same, without the pool-of-8 test beside it | 60-125 (4 of 10 over) | 29-45 | 5-15 |
   | Probe: no gap, two spares per slot | 14-67 | 6-21 | 3-9 |
   | Probe: 50 ms gap | 50-118 | 7-19 | 3-6 |
   | Probe: 100 ms gap | 55-90 | 8-19 | 2-8 |
   | 100 ms gap, 2 workers | 9-100 (1 of 10 at 100) | 8-19 | 2-5 |
   | **100 ms gap, 1 worker (now)** | **3-68** | 5-12 | 4-7 |

   The probes ran 8 times, without the pool-of-8 test. Chromium run alone, with no gap: 10 of 10 passed, but with medians up to 97 ms. The cause is worker start-up under load: the spares the first cancel started are still loading. The project owner chose the 100 ms rule (change table). The test now waits `SECOND_CANCEL_GAP_MS`, and CI runs one Playwright worker.
2. **"A person cannot cancel twice within 250 ms" (finding 2).** Corrected above, and in the spec's comment.
3. **Pool of 8 checked on no machine (finding 3).** The median rejection is now checked below 9 processors, and every rejection plus the freed time from 9 on. The plan's E3 row says the freed target is unverified. 10 runs, one worker: Chromium freed 65-146, Firefox 36-80, WebKit 7-25; slowest single rejection 97 ms (Firefox).
4. **A ready spare that crashes is replaced (finding 4).** `drop()` calls `refillSpares()`. New unit test; 25 pool tests.
5. **`WorkerStartError` exposure (finding 5).** Documented in the `pool.ts` header, not changed: a spare put into a slot while loading stops the pool if it fails to start.
6. **Nits.** Each measurement reports `sparesReady` / `spareTarget`, and the spec fails if the warm-up gave up. The header now says 2 × size threads is the steady state, about 3 × size just after a full cancel.

Final run (2026-12-23, `CI=1`, so one worker): the worker spec 10 times, 120 of 120 passed; the full e2e suite 30 passed and 6 skipped (no chunk lists), 32 s. Typecheck, lint and 78 unit tests clean.

## 4. E6: reference and display rules (branch `e6-reference-rules`, on `e3-followup`)

### What was built (`web/viewer/src/engine/`)

| File | What |
|---|---|
| `medoid.ts` | `medoid(x, y, {onProgress})`: position in the set, distance sum, runner-up gap. `gatherXY(score, dims, indices)` |
| `slicer.ts` | `linspace` (R2024a), `project`, `axisDistance`, `sliceAxis` (bounds, bins, members, step, centres), `gridSquares`, `referenceByAxisDistance` |
| `display.ts` | `pcaFirstAxis` (MATLAB's sign convention), `normaliseForDisplay` (every stage, named as in the golden file), `slicerDisplay` (conjugate first; S21) |
| `complex.ts` | Complex vectors as two Float64Arrays; conjugate and multiply exactly as MATLAB writes them |
| `engine.worker.ts`, `medoid-job.ts` | The `medoid` worker task; `runMedoid(pool, x, y, {signal, onProgress})`, with the buffers moved to the worker |

Indices are 0-based throughout; the golden file's are 1-based (`meta.index_base`).

### Decisions

- **Medoid with each distance computed once, bit for bit.** `getCenterCoordinate` is a double loop over all ordered pairs. `(a − b)²` equals `(b − a)²` exactly, and with `i` outer and `j > i` inner, every sum receives its terms in the same order as MATLAB's row. So the sums are bit-identical, at half the square roots: 715 million for all 37,818 shapes, not 1.43 billion. A unit test compares the sums with a literal copy of the MATLAB loop, bit for bit.
- **`linspace`:** `d1 + (k·(d2 − d1))/(n − 1)`, ends set exactly. It reproduces the golden bounds bit for bit; `d1 + k·((d2 − d1)/(n − 1))` misses one inner bound on each axis. This settles S11.
- **PCA** by the closed form for a 2 × 2 scatter matrix (`½·atan2(2sxy, sxx − syy)`), not an SVD, then MATLAB's sign rule (largest-magnitude element positive, first on ties). This agrees with MATLAB to 2e-15.
- **The golden `pca_coeff` is the whole 2 × 2 matrix as a list of rows.** `c(1)`, `c(2)` are column 1: `pca_coeff[0][0]`, `pca_coeff[1][0]`.
- **Group members** for the golden groups: every shape whose stack (`points/stack.u16`) is in the group's `stacks`, in ascending index. The two group medoids match, so the member order needs no other rule here (U6 defines groups properly).
- **No sampled medoid.** Not needed by the brief, and the timings below suggest the exact one may do at every size: for X0 (Q12).

### Golden comparison (`golden.test.ts`; skipped without the data folder, or set `SSE_EXAMPLE_DATA`)

All against `golden_exp1.json` and the Experiment 1 bundle's `points/score.f64`:

| Check | Result |
|---|---|
| x and y slice bounds | identical, bit for bit |
| Every shape's slice (7,845 × 2) | identical |
| Slice counts, step, centres | identical |
| 10 slice references | identical |
| 25 grid-square counts, 23 square references (2 empty) | identical |
| 5 index-set medoids (50 to 7,845 shapes) | identical; distance sums within 2.3e-15 relative, the runner-up gaps 2.8e-5 to 5.6e-3 of the sum (no fragile choice) |
| 2 group medoids (5,009 and 2,836 shapes) | identical |
| Sign terms (10 strips, 23 squares) | identical |
| PCA angle | within 8.9e-16 (strips), 2.1e-15 (squares) |
| Display stages (after rotation, after sign, normalised, display) | within 1.2e-15 relative (strips), 2.2e-15 (squares); 4 of the 10 strip `display` arrays are bit for bit. The test allows 1e-12 |

Unit tests on synthetic data run everywhere: 20 (ties, empty and single sets, NaN, a value exactly on a bound, the PCA sign convention, the S24 collapse to zeros, scaling).

### Medoid timings (2026-12-23; one engine at a time; pseudo-random points; a worker that has already started)

| Points | Chromium 161 | Firefox 162 | WebKit 27.2 | Node 24 (main thread) |
|---|---|---|---|---|
| 5,000 | 58 ms | 79-97 ms | 76-102 ms | 208 ms (the 5,009 group, before the JIT had warmed up; all 7,845 then took 117 ms) |
| 20,000 | 0.79 s | 0.85-0.87 s | 0.81-0.84 s | |
| 37,818 | 2.77-2.78 s | 2.98-2.99 s | 2.78-3.05 s | |

Two runs each. Progress is reported about every 4 million distances, and cancelling terminates the worker (E3). For Q12, an exact medoid of all of Experiment 3 takes about 3 s in the background. A sampled "approximate" medoid may not be needed; the client decides at X0.

### After A's review of #44 (2026-12-23, branch `e6-review-fixes`)

#44 merged into `e3-followup` with A's `e6-golden-ci` (#57), so the golden checks now run in CI from `web/fixtures/golden-exp1/` (A's finding 1, fixed by A). The rest, in `briefs/week-03/A-reviews.md` order:

2. **Tie-breaking and summation order** are tested only against `matlabLoop`, a JavaScript copy of MATLAB's loop; the golden file can't tell them apart. Said in `medoid.test.ts`'s header. A golden case with exact ties needs F5 re-run.
3. **MATLAB's explorer keeps the last of duplicate (x, y) matches.** New inventory row S19a, and the deliberate-differences table. `golden.test.ts` now asserts `explorer_lookup_matches` for every index set.
4. **All-NaN distances:** `referenceByAxisDistance` returns the first member, as MATLAB's `min` returns index 1. Was −1. Test updated.
5. **Sign flip near 45°:** documented in `pcaFirstAxis`. E7 (A) should compare intermediate stages up to that flip, and only the final stages strictly.
- Nits:
  - `complex.ts` no longer claims bit-for-bit agreement.
  - `runMedoid` copies `y` when it shares `x`'s buffer. New unit test; it fails without the fix.
  - `display.ts` documents that an all-NaN shape gives `signTerm` 0 where MATLAB gives NaN.
  - New e2e test: a medoid on 37,818 points, cancelled after its first progress report, rejects with `AbortError` within 100 ms. Passed 30 of 30 runs.

Checks: typecheck and lint clean; 107 unit tests pass and 1 is skipped (the golden fixture against the full example data, which isn't here); e2e under `CI=1`: 36 passed, 6 skipped.

## 2. Chunk read times for X0 (branch `x0-chunk-reads`, PR #51, merged)

- `src/check/chunk-reads.ts` and `e2e/chunk-reads.spec.ts` time whole-chunk and single-slot reads on C's three variant bundles (chunk sizes 512, 1,024, 2,048), through `check-folder.html`, in the three engines. They skip without C's chunk lists.
- Results and method are in `briefs/week-03/B-chunk-read-times.md`. In short, with a warm cache: one 4 MiB chunk takes 3-5 ms in Chromium, 6-12 in Firefox and 11-21 in WebKit. Single slots beat whole chunks below about 500-1,500 shapes.
- **X0 decision 3 (A):** keep 1,024 shapes per chunk; E2 and E5 choose slots or whole chunks per chunk. C deletes the variant bundles.
- A approved #51. Its optional point (put `window.chunkReads` behind a URL flag) is not done yet.

## 5. E2 outline cache (branch `e2-outline-cache`, not yet a PR)

- **E2 moved from A to me** on 2026-12-23 (plan E2 row and §9.1, A's commit `e8ead77`). Started in week 3; it finishes in week 4, as the plan says.
- `src/data/outline-cache.ts`, on A's E1 `DataSource`:
  - an LRU cache of per-shape outlines with a byte budget (default 64 MiB); a display cache only (G4);
  - per chunk, single slots or the whole chunk, switching at 32 needed outlines per 1,024-shape chunk. That is the per-chunk form of the 500-1,500-shape break-even: a 4 MiB chunk read cost as much as 12-45 slot reads;
  - a shape being read is never read twice;
  - a read is aborted only when every request waiting on it has cancelled;
  - at most 4 reads at once, and queued reads are dropped on cancel.
- 20 unit tests: eviction order, budget, cancellation, deduplication and the slot-or-chunk switch. One runs on the real Experiment 3 bundle through `FsSource` and skips without it. They passed 10 runs of 10, and two deliberately broken versions of the cache each failed a test.
- Committed as `28e55d0` on top of E1's `f2f1bb1`. #48 has now merged, and the data files did not change between `f2f1bb1` and the merge, so the branch needs only an update from `master`.
- **Week 4, as the project owner decided on 2026-12-23:** update the branch and open the PR. Also fix finding 1 of my #48 review (`briefs/week-03/B-reviews.md`): in the browser, a file that got shorter after opening gives `RangeError`, where it should give `FolderReadError` as `FsSource` does. Add a case for it to the shared suite in `source.test.ts` (A's request).

## Other tasks (state on 2026-12-23)

- **2. Chunk read times for X0: done** (section 2).
- **3. X0:** a meeting, to attend with the check page and L1 demo in each engine. Needs H1 (A) for the real-browser part.
- **4. E6: done** (section 4); #44 and its review follow-up #59 merged into `e3-followup`, which merged as #43.
- **5. E2 (outline cache): started**, finishing in week 4 (section 5).
- **Reviews:** A's #48 (E1), approved; `briefs/week-03/B-reviews.md`.

## Branches (the project owner pushes)

*Updated 2026-12-23.*

| Branch | What | State |
|---|---|---|
| `e3-followup` | E3 follow-up, E6 (#44), E6 review fixes (#59), this log | Merged to `master` as #43 |
| `x0-chunk-reads` | Chunk read times | Merged as #51 |
| `b-week3-reviews` | My review of #48, and this log's end-of-week update | To push; PR to `master` |
| `e2-outline-cache` | E2 | Local; PR in week 4, after an update from `master` |

**Before closing the session:** delete the Playwright browsers and the npm cache from the scratchpad (about 1.2 GB).

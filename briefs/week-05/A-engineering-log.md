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

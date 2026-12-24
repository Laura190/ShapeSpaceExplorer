# Week 5 brief: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **Your week in one line:** finish the streaming reducer (E5) and the averaging cases in the validation harness (E7), then hold the **M2 sign-off** with the client.

Tickets: **E5** (finish), **E7** (averages: index sets, groups, FFT fields), the **M2 sign-off**, reviews, records. About 5 days. U1 moves to B this week (see `week-04-review.md`), so your week 6 starts with U2. Read `week-04-review.md` first.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `b7186b4` or later. Protected: PR, **eleven** required checks, branches up to date. Work in your own worktree; never switch the main checkout |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 E5, E7, U1, U2; §7.2 (gate); §9.1; §9.2 Q12 |
| Your E5 so far | `web/viewer/src/engine/stream-mean.ts` (`streamShapeMean`, `planChunks`, `readOutline`), `restarts.ts` (`RestartCoalescer`), `engine.worker.ts` (task `shapemean-chunk`). Week-5 list: your week-4 log, end of "day 5" |
| E4 | `src/engine/fft.ts`, `bam.ts` (`ShapeMeanAccumulator` with `merge` and `state`); fixture `web/fixtures/bam-exp1/` |
| E7 | `src/validate/cases.ts` (the `averages` place is marked), `cli.node.ts`, `scripts/validate.mjs`. B's notes in `briefs/week-04/B-engineering-log.md` §3, with your plan for the averages at the end |
| Golden | `/home/camdu/Documents/sse_example_data/golden/golden_exp1.json`: `index_sets.sets[].mean`, `groups.groups[].mean`, `fft.shapes[]` (`coords_comp`, `computed_*` and `stored_*` for `sum_curve`, `fft_conj` and `fft_flip`) |
| Bundles | `/home/camdu/Documents/sse_example_data/bundles/exp1/` and `.../exp3/` |
| Your log | `briefs/week-05/A-engineering-log.md` (create it) |

Disk: 4.1 GB free. The heap profile needs a Chromium build (about 720 MB): put it in your scratch folder and delete it the same day.

## Day 1: records, the date, and the briefs PR
1. **The M2 sign-off date:** fix it with the client through the project owner, for day 4 or 5 (half an hour). Put it in the plan's Q12 row. *Set 2026-12-23:* **day 4**.
2. **Ask the project owner to open the PR for `week-05-briefs`,** and review and merge it before the week's other PRs (review problem 1). It also brings the week-4 briefs and the X0 outcome table to `master`.
3. **Plan §9.1** is adjusted on `week-05-briefs`: U1 moves to B in week 5, and U2 starts your week 6. Check the rows and change them if you disagree.
4. **#56 (TypeScript 7):** run the typecheck once on its branch and note in your log what breaks. Leave the PR blocked.
5. **The client's folder check:** the week-4 brief asked for Chrome, Edge, Firefox and Safari. Only Chrome and Firefox (on the laptop) are recorded. Ask the project owner whether the client sent the rest. If not, it waits for R4 (the client's Mac).
   *Answered 2026-12-23 (project owner):* the client sent no other browser results, so Edge and Safari wait for R4.
6. *Added 2026-12-23 (A, project owner's decision):* **move lint to oxlint with TypeScript 7, after E5,** so B isn't waiting. Replace ESLint + typescript-eslint with oxlint + `oxlint-tsgolint`; map `recommendedTypeChecked` to `.oxlintrc.json` and list any rule oxlint lacks; TypeScript 7 for `tsc` and the build; `@types/node` stays at 24, to match `.nvmrc`. Then close #56. The week-3 decision and this week's trial are in the log.

## Days 1-3: E5 finish
Your list from last week:
- **Many accumulators in one pass:** each index set with its own reference (slicer slices, grid squares, groups). Read each needed chunk once, and feed it to every accumulator with shapes in it. Merge in chunk order, as now, so the results stay bit-identical whatever the pool size. B's E7 slicer cases use it (see B's brief). Land this first, and tell B the function name and its signature.
- **Cap slot reads per chunk.** At most 31 run at once today. Pick a cap, and write the measured read time into your log.
- **The fixed-seed sampled mode:** for R1 and the "approximate (N of M)" label. Name the generator and the seed, and record them in the result, so a run can be repeated. Write the sampling rule into the plan's E5 row.
- **Done when (plan E5):** an exact all-shape average of Experiment 3 (37,818 shapes) in **real Web Workers in the browser**, with flat memory. Attach the heap profile to the PR: JS heap over time, and the peak against the outline count. Also give the time, and the bytes read against the size of `shapes/`.
- The coalescing rule stands: cancels on one pool are at least 100 ms apart.

## Days 3-4: E7 averages (your half)
In `cases.ts`, where the `averages` place is marked:
- **The five index sets:** the means against `index_sets.sets[].mean`, through E5 on the bundle. In fixture mode, run `first_50`, `stack_1` and `random_500_seed_42` from `bam-exp1`, and skip the two larger sets with the reason. That's your own plan from week 4.
- **The two groups:** the means against `groups.groups[].mean`, each aligned to its golden `reference_index`.
- **FFT fields, 10 shapes:** `sum_curve`, `fft_conj` and `fft_flip` from your `fft.ts`:
  - from the golden `coords_comp` (Float64): within **1e-12** of `computed_*`;
  - from the bundle's Float32 outlines: within the gate.

  Report `stored_*` against `computed_*` too. MATLAB's own gap is 2e-14.
- `AVERAGE_TOLERANCE = 1e-5` relative to the largest |MATLAB point| (plan §7.2), separate from the display tolerance.
- **Done when:** `npm run validate -- --bundle bundles/exp1 --golden golden_exp1.json --group-csv …` passes every case with nothing skipped, together with B's slicer cases. The fixture mode passes in CI. **Ask C to review** the FFT and averages cases: C reviewed the numpy reference.

## Day 4 or 5: M2 sign-off (half a day, with the client)
- **Before the meeting:** write `briefs/week-05/M2-sign-off.md` for the client, one page in plain words. It covers:
  - the E7 report for Experiment 1: every case, its largest error and its tolerance;
  - E5's Experiment 3 result: time, memory and the heap profile;
  - what is not covered yet, and when it will be (tracks in U4; real Safari in R4);
  - the MATLAB version the reference came from.
- **At the meeting:** show the report. If the client wants, show an average beside MATLAB's. Then ask for sign-off, or a list of what to fix.
- **Record:** the outcome in the plan (§6, M2 heading; Q12), and in your log. If something must be fixed, it goes into week 6 as a named task, ahead of U2.

## Throughout
- **Review:** B's U1 store design note on day 1 (it decides how U2-U5 share state), B's U1 PR and slicer cases, and C's P1 versioning and executables.
- **Optional, if there's time:** open GitHub issues for M2 and M3 (E5, E7, U1-U6), as week 1 did for M0 and M1, so PRs can close them.

## End of week 5, you should have
- [ ] E5 merged: many accumulators, slot cap, sampled mode; Experiment 3 heap profile on the PR
- [ ] E7: every Experiment 1 case passing, averages and FFT fields included, nothing skipped on the full data
- [ ] M2 sign-off held, with the outcome recorded (or the fixes listed for week 6)
- [ ] `week-05-briefs` merged; the #56 note in your log
- [ ] Lint moved to oxlint with TypeScript 7, and #56 closed
- [ ] Your log written, with any deviation written back into the plan

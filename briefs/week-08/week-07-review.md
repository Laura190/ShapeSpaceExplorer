# Week 7 review

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-25.
- **Reviewed:** `master` at `d14c1f5` (PRs #109 to #120; #115 was a test PR, closed on purpose), the week-7 briefs and logs in `briefs/week-07/`, and the CI runs. No PR is open.

## Verdict: week 7 is complete, and the team is a week ahead

Every task in the A, B and C briefs is merged. Two tickets came in a week early:
- A finished **R2** (#117, #118), which was planned for week 8;
- B built most of **U4** (#112), planned for weeks 8-9.

| Ticket | Owner | State |
|---|---|---|
| U3 | B | Done; marked done in the plan |
| U5 | A | Built, and checked against MATLAB's values |
| R2 | A | Finished, a week early |
| U4 | B | Built; checking left |

**The client's tasks did not happen; the client is away.** The client's three JSON and PNG files for U2 never came, nor the optional 3 × 7 Slicer export, nor the week-9 day. The client is away for week 8 as well, so week 8 is planned without them (project owner, 2026-12-25).

Waiting on the client:
- **U2:** the client's run of `average_selection.m` on the three selections, and a look at the PNGs. A made the rest of the check as strong as it can be without the client:
  - **real MATLAB numbers through the whole `validate --selection` path.** These are the five golden index sets, which the client already averaged with the Explorer's rule in week 3. All pass, with a worst error of 9.4e-9, and each wrong answer is caught;
  - a re-check that the three files sent to the client are still reproduced byte for byte by `master`.
- **U4:** "S confirms the behaviour".
- **P1:** the Windows conversion, planned for day 5 of week 9. C has the executable built and downloaded early (C's log). Its GitHub artifact expires on 2027-01-08. If the client isn't back for week 9, the run moves to the first week they are, and P1 moves with it.
- **P3:** "reviewed by S", and **P4**, UAT.

| Brief item | Owner | State | Where |
|---|---|---|---|
| #106, #107, week-7 briefs merged | Project owner | **Done** before day 1 | #106-#108 |
| Markdown-only PRs skip the heavy jobs; macOS only for converter changes | A | **Merged.** The test PR, #115, was mergeable in **19 s** with all 11 required checks met. C's and B's review points were fixed (`*.markdown` counts as Markdown; Markdown dropped before the converter-path test) | #109, #116, #119 |
| `check_copied_functions.py` in CI | A | **Merged.** It was shown failing in CI once, with a changed copy | #109 |
| `average_selection.m` read against MATLAB | A | **Done**, line by line, with no error found. Experiment 1 has no duplicated score pairs, and `_med` holds the same data as `CellShapeData.mat`, bit for bit. **Still never run** | A's log |
| The client's three selections validated | A, client | **Not done (client away).** The golden sets are validated in their place, and now a test | #119 |
| U5: every feature, clamp, missing colour, cyclic Orientation | A | **Merged.** It equals C's reference after `Math.fround` for all 50 shapes × 6 features. Choosing a feature on Experiment 3 takes 0.45-0.71 s the first time and about 0.4 s after that | #113, #116 |
| R2 | A | **Finished.** Context loss is recovered without a reload (the plot is rebuilt on a new context); there's a status strip, a frame-time monitor, long tasks and a capability check | #117, #118 |
| U3 finished: Equal axes in the URL, SVG and PNG, other slice counts, `formatRanges` moved | B | **Merged; U3 done** | #110 |
| U4: reader, track picking, both panels, frames, golden centres of mass | B | **Merged** after A's review. A shared-read abort bug was found and fixed. All three golden tracks match exactly after `Math.fround` | #112 |
| Week-9 hand-over | C | **Merged.** The project owner chose the university file share; the executable is built and downloaded early | #114, #120 |
| The build fails if an excluded module comes back | C | **Merged.** It was shown failing twice. **pytest is now left out too** (project owner: yes), so the executables are 54 MB on Windows, 31 MB on macOS and 72 MB on Linux | #111 |
| Reviews | All | **Done**, but #109 was again merged before B and C had read it (problem 2) | |

## Checked today, on `master` `d14c1f5`
- **Viewer:**
  - **540 unit tests pass** with the example data (524 pass and 11 are skipped without it);
  - typecheck, lint and build are clean.
- **`npm run validate`:** on `bundles/exp1`, with the golden file and the client's group CSV, **36 passed, 0 failed, 0 skipped**.
- **Converter:** **354 tests pass** and 4 are skipped (3 Windows-only, and the `SSE_EXECUTABLE` test) with the real data. Ruff is clean.
- **CI and Pages:** green on `master` for the last three merges, macOS included. U3, U4, U5 and R2 are live on the Pages site.

## Problems found
1. **Every client check is now queued up.** U2, U4, the optional Slicer export, the week-9 conversion and later P3's review all wait on one person who is away. Each of these is a "done when", so nothing can be closed, even if the code is right.
   - **For week 8:** A writes one message to the client, listing everything we need from them in order, with the time each takes. The project owner sends it when the client is back, so they get one request, not five.
   - Everything that doesn't need the client moves forward: R3, R1, R5, the Experiment 3 performance pass and the viewer guide pages.
   - The plan's risks table now has a row for the client's time (§9.3, added with these briefs).
2. **Reviews still come after the merge.** #109 was merged while B was reading it, and before C's review. Both reviews then needed a follow-up PR (#116), and one of C's points needed a third (#119). Week 6's rule says a PR that names a reviewer waits for that review. **Rule, stated once more:** the PR description names its reviewer, and the project owner merges only after the reviewer's approving comment. A one-line PR is no exception.
3. **A flaky test was hiding on `master`.** `open-bundle.spec.ts` failed in 1 of 20 runs on `master`, a camera-report race after the plot was destroyed. A fixed it in #118 (40 of 40 runs then passed). B also saw one Vitest failure that couldn't be reproduced or named (B's log; the likeliest is a 1 s `waitFor`, now 10 s). **Rule:** when a test fails once and passes on a rerun, write it in your log with its name and output. Never rerun it without a note.
4. **A `master` run marked failed was a macOS capacity failure, not a code failure** (#113's run). Pushes to `master` still ask for macOS whatever changed, so this will happen again. **Rule:** when a `master` run fails, read which job failed before treating it as a code failure. A macOS job that was never given a runner isn't one.
5. **Records PRs are fewer, but still separate.** #119 and #120 were the end-of-week records PRs, one per person, as the new rule asks: an improvement on week 6's six. Keep it that way.
6. **Disk: 3.5 GB free.** That's enough for a day's Chromium install (about 720 MB), which A may need for the heap profile (A's brief). Delete it the same day.

## What this means for week 8
The client is away, so week 8 does everything that needs no client. That takes work from weeks 9 and 10 now, and keeps weeks 9-11 for the client's checks and UAT.
- **A:**
  - **R3**, the error paths (from week 9);
  - **the Experiment 3 performance pass**, with the heap profile for §8 (from week 10);
  - **a dry run of the §8 acceptance checklist;**
  - **the viewer half of the P3 guide;**
  - **the message to the client** for when they're back.
- **B:**
  - U4's checks that need no client, Experiment 3 and the "Open its track" test;
  - **R1**, limits and warnings (from week 9);
  - **R5**, accessibility (from week 10).
- **C:**
  - the **published format spec** page for P3;
  - the **licence texts** P5 must ship, laid out so the project owner's PyInstaller decision becomes a yes or no;
  - Experiment 3's conversion timed with the executable, for the guide;
  - reviews.
- **No client brief this week.**

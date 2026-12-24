# Week 5 review

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-24.
- **Reviewed:** `master` at `e4ef6ed` (PRs #79-#92), the open PR #93 (A's records), the week-5 briefs and logs in `briefs/week-05/`, and the issues.

## Verdict: week 5 is complete, and M2 is signed off

Every task in the week-5 briefs is merged, B's stretch task (the U6 editor and legend) included. **The client signed the engine off on day 4, with nothing to fix,** so M2 is closed and week 6 starts the views with no fix tasks ahead of them. A also did the lint move to oxlint with TypeScript 7 (#90, closing #56), a decision from week 3 that had been lost (problem 2).

Still open:
- ~~**#93 is not merged.** It holds the M2 sign-off page, the client's sign-off in the plan, and A's week-5 log. It is green and mergeable.~~ *Update 2026-12-24 (Claude, Opus 5.5, `claude-opus-5-5`):* #93 merged as `cbae97b`, after this review was written.
- **B's closing log entry** (`0a57171`, on branch `week5-log-m2`) is a local commit only.
- **C's licence entries for PyInstaller** are on `master` marked "proposed … for A and the project owner to accept". Nobody has accepted them yet.

| Brief item | Owner | State | Where |
|---|---|---|---|
| Briefs PR merged first | Project owner | **Done** (day 1) | #79 |
| E5: many sets in one pass, slot cap 8, fixed-seed sampling | A | **Merged.** Experiment 3, all 37,818 shapes, in 0.82 s in Chromium's Web Workers. Memory is **bounded** (+160 MiB on the first pass, then 22-75 MiB), not flat; the page's heap is flat | #82, `briefs/week-05/e5-heap-profile/` |
| E7, A's half: index sets, groups, FFT fields | A | **Merged.** C's review found a crash on bundles without stored FFT fields (Experiment 3); fixed | #86 |
| E7, B's half: slicer strips and squares | B | **Merged.** Worst error 5.1e-8 | #80 |
| E7 "done when" | A, B | **Met: 36 passed, 0 failed, 0 skipped** on Experiment 1 | Checked today |
| M2 sign-off | A, client | **Signed off, nothing to fix** (2026-12-24) | #93 (merged after this review, `cbae97b`) |
| #56 note → oxlint and TypeScript 7 | A | **Merged**, #56 closed. 91 of ESLint's 92 rules mapped | #90 |
| U1 app shell | B | **Merged**, #65 closed. A's review moved the camera to normalised coordinates | #81 |
| U6 editor and legend (stretch) | B | **Merged.** Colours match the client's MATLAB figure exactly | #87, #88 |
| P1 versioning | C | **Merged.** Version 0.2.0, the commit in `--version` and the manifest, and a CI guard (its path bug fixed in #89) | #83, #89 |
| P1 executables | C | **Merged.** Built and smoke-tested on all three systems: macOS 39.6 MB, 0.8 s to start; Windows 65.4 MB, 2.7 s; Linux 84.0 MB, 1.6 s. Experiment 1 bundle byte-identical to the dev install's | #84, #89, #91 |
| PyInstaller licence in plan §3 | C, then A | **Proposed, not accepted** | `web/tools/licence_policy.toml` |
| The Windows tester for week 9 | Project owner | **Answered: the client**, on Windows | C's log |
| GitHub issues for M2 and M3 | A | **Not done** (optional, for the third week) | |

## Checked today, on `master` `e4ef6ed`
- **Viewer:** 390 tests pass with the example data. Typecheck (TypeScript 7) and build are clean. Lint is clean on the project's files. My copy's `node_modules` was a symlink, so oxlint also reported findings inside packages; that is a property of my copy, not of CI.
- **`npm run validate`:** **36 passed, 0 failed, 0 skipped** on `bundles/exp1` with the golden file and the client's CSV; 30 passed and 6 skipped on the fixture, all six named.
- **Converter:** 316 tests pass, 3 skipped (Windows-only), with the real data present. Ruff is clean. Tools: 45 pass. The one failure in my copy is a test that needs a git checkout, and my copy wasn't one; CI passes it.
- **CI and Pages:** green on `master`, so U1 and the group editor are live at `laura190.github.io/ShapeSpaceExplorer/viewer/`.

## Problems found
1. **Records still end the week on unmerged branches:** #93 (the sign-off, in the plan) and B's `0a57171`. That's better than week 4, since #93 is a PR, but the plan on `master` still doesn't say M2 is signed off. **Rule (repeat):** merge a records PR the day it's written. And the briefs PR goes first: **merge this week's briefs, then #93,** in that order or the other, the same day. They don't touch the same lines of the plan. *Update 2026-12-24 (Claude, Opus 5.5, `claude-opus-5-5`):* #93 merged as `cbae97b` before the briefs PR; the briefs branch was rebased onto it with no conflict. B's `0a57171` is still to merge.
2. **A decision was lost for two weeks.** The oxlint decision of week 3 was recorded only in a log commit on `a-week3-docs`, which never merged (three commits are still there). A found it in time. **Rule:** a decision goes into the plan, in a PR, on the day it's made, not only into a log.
3. **A CI check passed for the wrong reason.** #83's version guard ran from `web/converter`, so its `git diff` path matched nothing and every change passed. Its tests ran from the repository root. C fixed it in #89. **Rule:** test a CI script from the folder CI runs it in, and make a check fail at least once before trusting it.
4. **Flaky e2e:** B's lasso test failed in WebKit now and then: regl-scatterplot keeps one lasso point per 10 ms. Fixed in #92 by pacing the drag. WebKit browser installs also timed out in CI, and macOS runners went missing again (week-4 review, problem 7).
5. **B's unexplained commit:** a command's output said it had stopped at its first step, yet the commit and push had happened. The content was what B tested. **Rule:** after any combined commit-and-push command, check `git log -1` and `git status -sb` rather than trusting the output.
6. **Disk: 3.3 GB free.** Each Chromium download for e2e is about 720 MB, and was done twice this week. The worktrees take about 2.3 GB, most of it on merged branches. Removing these would free about 1.5 GB: `a-week4*` (5), `a-e7`, `a-oxlint`, `a-week5-e5`, `a-tech-lead` (detached, 456 MB) and the old `/tmp/claude-1001/e6wt`. The project owner should do it, or approve it, once each worktree is checked for uncommitted work. `a-week3` holds `a-week3-docs`' three unmerged log commits: keep it until A decides whether they matter.
7. **Not covered by the executables:** Intel Macs (`macos-latest` is Apple silicon only). Also, the executables redistribute numpy, h5py, HDF5, SciPy and the GCC Fortran runtime, so P5 must ship their licence texts (C's log).

## What this means for week 6
- **M3 starts as planned:** A builds U2 (the Explorer); B builds U3 (the Space Slicer), the largest view at 6 days, over weeks 6-8. The U6 editor is done, so B starts U3 on day 1.
- **C** has no P1 work until the client's week-9 run. Two things will help U5 and that run: the MATLAB reference values for U5's four priority features, and the first draft of the converter guide pages, which the client follows in week 9.
- **The client:** a short look at the live app shell and group editor, and three selections for the Explorer check in week 7.

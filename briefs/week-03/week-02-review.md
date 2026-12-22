# Week 2 review

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-22.
- **Reviewed:** `master` at `b4496ff` (PRs #30-#41), the week-2 briefs, logs and reviews in `briefs/week-02/`, issues #3-#16.

## Summary

Week 2 finished everything it planned, and some of week 3's work: C3, V1, L1, E3 and the MATLAB behaviour inventory are merged. M1 now lacks only H1 (deployment), F6, C4 and the spike review X0.

| Ticket | Owner | State | Notes |
|---|---|---|---|
| C3 bundle writer (#11) | C | **Merged** (#31), closed | All five layers. `sse-convert check` added. The golden centres of mass match MATLAB for every frame. Its last "done when" (round trip on the fixture bundle) moves to F6 |
| V1 skeleton and bake-off (#13) | A | **Merged** (#37), closed | regl-scatterplot chosen with measured numbers (`A-v1-bakeoff.md`). Experiment 3 draws from a local folder in 0.19-0.51 s. Preact + signals added. **No integrated-GPU numbers yet** |
| Test-bundle generator | A | **Merged** (#36) | Not in the plan. B and C both used it, and C's Python checks agree with it |
| L1 local folders (#15) | B | **Merged** (#32), closed | All three Playwright engines open the real Experiment 3 bundle (159 files, sha256 matches, 0 requests). A check page and a client sheet are ready for H1 |
| E3 worker pool | B | **Merged** (#33) | Planned to finish in week 3. Warm spares, and the 100 ms target defined as a median (project owner's decision) |
| MATLAB behaviour inventory | B | **Merged** (#34, corrections #41) | `web/viewer/docs/matlab-behaviour.md` |
| CI gaps | C | **Recorded** (#38), plan §7.3 | Six gaps with owners. Items 2, 3 and 4 are due in week 3 |

## Checked today, on `master` `b4496ff`

- **Converter:** 157 tests pass, including the golden centre-of-mass test with the real data; ruff is clean.
- **Bundles:** `sse-convert check` passes on both `bundles/exp1` and `bundles/exp3`, with the hashes recomputed.
- **Viewer:** 75 unit tests pass; typecheck, lint and the build pass (main page 241 KB, 82 KB gzipped).
- **CI on `master`:** green since #40.

## Problems found

1. **`master` was broken for about 13 minutes on 2026-12-22.** A merge conflict in `vite.config.ts` was resolved in GitHub's web editor (`d01d9d5`). The editor left the conflict text in the file, and PR #33 was merged while its CI run was red. #40 repaired it. **Fix:** protect `master` so a PR can merge only when CI is green (a GitHub setting; the project owner changes it). Resolve conflicts locally, where the tests run.
2. **A PR was merged before its review fixes.** #34 merged the inventory, and the fixes then needed a second PR (#41). **Rule:** merge only once the reviewer has approved the final commit.
3. **Bake-off has no integrated-GPU numbers.** Plan V1 asks for them. All numbers come from a 2009 NVIDIA GT218. Open for X0.
4. **Safari has been tested only as WebKit,** headless and in CI. The client's browser check sheet (`briefs/week-02/B-client-browser-check.md`) is the first real-browser check, and needs H1 deployed.
5. **E3 has two cases not measured:** a second cancel while the spares are still reloading, and a pool of 8 workers.
6. **The main checkout's converter environment is out of date.** `web/converter/.venv` lacks `jsonschema` (added by C3), so `tests/test_writer.py` fails to import there. **Fix:** after each pull, run `uv pip install -r requirements-dev.txt -e .` in `web/converter`.
7. **Disk is 95% full:** 5.9 GB free on the development machine. Experiment 3 bundle variants are about 155-215 MB each, and Playwright's browsers about 1.1 GB. Delete scratch bundles and browsers after use, and don't copy raw `.mat` files.
8. **Stale branches and worktrees.**
   - Local branches, all merged: `a-week1-decisions`, `c3-writer` (still checked out in a worktree), `f4-bundle-spec`, `plan-ci-gaps`, `plan-local-only`, `v1-scatter` (the main checkout is on it).
   - Remote branches, merged: `e3-worker-pool`, `plan-ci-gaps`, `a-week1-decisions`.
   - The project owner can delete these, and should switch the main checkout back to `master`.
9. **No client dates are recorded in the repository** for X0 (end of week 3) or M2 sign-off (week 5). Q11 (the Slicer CSVs) is still open; they are needed by week 6.

## What week 3 changes in the plan

- **E3 is done**, so B starts **E6** (reference and display rules) in week 3 instead of week 4. If time allows, B also takes **E2** (outline cache) from A. **A confirms this move** and records it in plan §9.1.
- **A starts E4** (BAM port, 3 d) in week 3, after H1 and X0. E4 is the longest task before the M2 sign-off.
- **X0 needs data for two decisions:**
  - **chunk size:** from C4's sizes and selection counts, and B's browser read times;
  - **Int16 or not:** from C4's sizes.

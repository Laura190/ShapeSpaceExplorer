# Week 3 review

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **Reviewed:** `master` at `36cbfe1` (PRs #42-#64), the week-3 briefs, logs and reviews in `briefs/week-03/`, issues #3-#16.

## Verdict: the engineering is complete, but the spike review is not

Every engineering task in the week-3 briefs is merged, and A's E1 and E4 start were done too. **X0 is not done.** The decision paper is ready, but nothing records that the review was held: #16 is open with no comments, and the plan's X0 row and §3 defaults are unchanged. M1 is therefore not closed. X0 moves to the start of week 4.

*Update 2026-12-23:* the client has since agreed decisions 1 and 3-6. Decision 2 waits for their laptop check. Decision 7 is **go**, given after the engine explainer `S-averaging-engine.md`. See the outcome in `briefs/week-03/X0-decisions.md`.

| Brief item | Owner | State | Where |
|---|---|---|---|
| CI gap 2: docs build in CI | A | **Merged** | #45 |
| H1: Pages from Actions (#14) | A | **Merged, live, closed.** The live check in Chrome showed no requests after opening Experiment 3 | #46, `A-h1-network-tab.webp` |
| CI gap 4: Dependabot | A | **Merged.** It works: #55 merged; #56 (TypeScript 7) fails and is blocked, correctly | #47 |
| `master` protection, Pages source | Project owner | **Done.** Eight required checks; macOS runs but isn't required (GitHub capacity) | `A-repository-settings.md` |
| X0 decision paper | A | **Ready to send** | #50, `X0-decisions.md` |
| **X0 held, decisions recorded, M2 date** | All, client | **Not recorded** | #16 open |
| Integrated-GPU run | A | **Not done**: no laptop found | X0 paper, decision 2 |
| Client browser check sheet | Project owner | **Not recorded as sent** | `briefs/week-02/B-client-browser-check.md` |
| E1: `DataSource`, `LocalDirSource`, `FsSource` | A | **Merged.** It found two bugs, both fixed | #48 |
| E4 started: numpy reference | A | **Merged.** All five golden sets within 1e-14 at Float64, and 1e-8 from Float32 outlines | #49; C's review #62 |
| E3 follow-up | B | **Merged.** It led to the "cancels 100 ms apart" rule, now in E5 and U3 | #43 |
| Chunk read times | B | **Merged** | #51 |
| E6: reference and display rules | B | **Merged.** Golden references identical; exact medoid of all 37,818 shapes in 2.8-3.1 s | #44, #59, #57 (golden checks in CI) |
| E2: outline cache | B | **Started.** 20 tests, local branch `e2-outline-cache` only, no PR | B's log §5 |
| C4: size and time report (#12) | C | **Merged, closed** | #52 |
| F6: fixture and contract test (#8) | C | **Merged, closed** | #53 |
| CI gap 1: Windows and macOS | C | **Merged**, done a week early, with a safer folder swap | #54 |
| Q11: MATLAB Slicer tables | Client | **Resolved.** The re-run matches the golden counts; `groups.mat` received | #64 (open) |

## Checked today, on `master` `36cbfe1`
- **Converter:** 197 tests pass, 3 skipped (Windows-only). The real data was present, so the golden tests ran. Ruff is clean.
- **Viewer:** 157 tests pass, 1 skipped. Typecheck, lint and build are clean.
- **CI and Pages:** green on `master`. The one red run (#62's merge) was the macOS job, cancelled while waiting for a runner. It isn't a required check.

## Problems found
1. **X0 has slipped,** and M2 (week 5) depends on its go decision and on the client's answers to the fidelity gate (decision 5) and the sampled-medoid limit (decision 6, now 40,000 shapes). Hold it early in week 4.
2. **Integrated GPU still unmeasured.** The bake-off pages were deleted when V1 merged, so the client can't run them from the site. **Fix (A, week 4):** add a small frame-rate readout page to the deployed build, so whoever has a laptop, or the client's Mac, can run it from the live site.
3. **Process slips with stacked PRs:**
   - #53 was merged into its stack base before C's fixes were pushed. A force-push then briefly dropped it.
   - `master`'s required check names were swapped early, which blocked every PR until they were restored.
   - Both are recorded in A's log, and the merge rule is unchanged: merge only after the reviewer approves the final commit, with CI green. **Add:** for stacks, merge from the bottom up into `master`, and only change required checks in the same hour as the PR that renames them.
4. **Sessions sharing the main checkout:** A switched its branch under C's session, and C's uncommitted files moved with it. They were recovered. **Rule:** every person works in their own worktree, and nobody switches the main checkout.
5. **Disk is 97% full:** 3.5 GB free. B's log asks for its scratch Playwright browsers and npm cache (about 1.2 GB) to be deleted.
6. **Open PRs:** #56 (Dependabot, TypeScript 7: fails, A's later) and #64 (Q11 records).
7. **Week-3 checklists not ticked** in the briefs, though the logs record the work. The logs are the record; ticking the briefs is optional.

## What this means for week 4
- **X0 on day 1 or 2,** with the client. M1 closes when #16 records the decisions.
- **E4 is now the critical path to M2.** A's week 4 is X0, then the E4 TypeScript port, then E5 started.
- **B takes two jobs off A's path:** after E2 is finished, the U6 data layer (no UI; U1 is week 6) and the E7 harness scaffold with E6's cases. A confirms the move in plan §9.1.
- **C is ahead** (P1's CI prerequisite is done), so C starts P1 groundwork: CI gap 5 (Python versions), reading a user's `groups.mat`, and `pipx install` from the repository.

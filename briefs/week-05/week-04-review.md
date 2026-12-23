# Week 4 review

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **Reviewed:** `master` at `b7186b4` (PRs #66-#77), the week-4 briefs (on `week-04-briefs`), the logs and reviews in `briefs/week-04/`, and issues #3-#65.

## Verdict: week 4 is complete, and M1 is closed

Every task in the week-4 briefs is merged. X0 is done: decision 2 was settled by the client's laptop check, with no change; #16 is closed, and so is M1. A got further than the brief asked: E5's exact single-accumulator path is merged too.

Three things remain open:
- **The M2 sign-off date.** The client has agreed to meet in week 5, but no date is set yet.
- **Two of A's brief items:**
  - the plan's §9.1 week rows were not adjusted for the work B moved forward;
  - A's log has no note on what breaks with TypeScript 7 (#56).

  Both carry into week 5.
- **The week-4 briefs and the X0 outcome table were never merged.** They were only on `week-04-briefs`. They are merged into `week-05-briefs` now, so they reach `master` with this week's briefs.

| Brief item | Owner | State | Where |
|---|---|---|---|
| Drawing check page `check-scatter.html` | A | **Merged, live.** Also tells a masked or generic renderer name ("unknown") from hardware and software | #67 |
| Client's laptop check (X0 decision 2) | Client, A | **Done.** HD Graphics 520: Firefox about 60 fps, Chrome 30 fps; the viewer's settings kept | #76, #77; A's log |
| #16 closed, M1 closed | A, project owner | **Done** | #77 |
| M2 sign-off date | A with the client | **Meeting agreed, date not set** | A's log, last entry |
| E4: FFT, BAM, `shapemean` in TypeScript | A | **Merged.** Within 1e-12 of numpy; 3e-9 to 1e-8 from MATLAB, about 1,000× inside the gate. C's five suggestions done | #74 |
| E5 started: exact single-accumulator path | A | **Merged.** Bit-identical whatever the pool size; restarts coalesced 100 ms apart | #75 |
| Plan §9.1 adjusted | A | **Not done** | Done in this branch (below) |
| #56 (TypeScript 7): what breaks | A | **Not recorded** | Carried into week 5 |
| #64 (Q11 records) | A | **Merged** | #64 |
| E2: outline cache, and E1 finding 1 | B | **Merged.** The fix found that `FsSource` had the same bug | #66 |
| U6 data layer | B | **Merged.** 5,009 and 2,836; the client's group CSV matched **byte for byte** | #68 |
| E7 scaffold `npm run validate` | B | **Merged.** 20 cases on Experiment 1 and on the fixture in CI; averages marked for week 5 | #73 |
| CI gap 5: newest Python | C | **Merged.** 3.14 tested; `requires-python` capped below 3.15 (no h5py wheels) | #70 |
| `--groups-mat` | C | **Merged.** The client's file gives the same `groups.json` as `--experiment1-groups` | #71 |
| `pipx install` and plain messages | C | **Merged.** CI installs with pipx on all three systems and runs the installed command | #72 |
| Guide outline | C | **Merged** | `web/converter/docs/guide-outline.md` |
| Client's folder check (Chrome, Edge, Firefox, Safari) | Client | **Not recorded.** The laptop runs cover Chrome and Firefox on Linux only | Week-4 brief S, task 2 |

## Checked today, on `master` `b7186b4`
- **Viewer:** 306 tests pass with the example data present. Typecheck, lint and build are clean.
- **`npm run validate`:** 20 passed, 1 skipped (the averages, as planned), on the fixture and on `bundles/exp1` with the golden file and the client's group CSV.
- **Converter:** 299 tests pass, 3 skipped (Windows-only). The real data was present, so the golden and `groups.mat` tests ran. Ruff is clean.
- **CI:** green on `master`; macOS was still queued and isn't required. There are now **eleven** required checks, with "Converter and tools (Python 3.14, ubuntu-24.04)" added at #70's merge, as planned.

## Problems found
1. **The briefs branch was never merged.** The team worked from `week-04-briefs` on GitHub, but `master` had neither the briefs nor the X0 outcome table. When `master` moved, the branch went into conflict (§9.2, the Q11 and Q12 rows). **Rule from now on:** the week's briefs branch gets its PR on day 1 and merges once the project owner has read it, before the week's other PRs.
2. **Commits added on GitHub after a push.** Copilot Autofix added commits on #66 and #68 after the developer's push, and #68's added a check (`348409a`). B pulled before changing anything, so nothing was lost. **Rule:** before you change a pushed branch, pull it, and say in your log when someone else's commits are on it.
3. **Stacks again:** c5 → c6 → c7, u6 → e7 and e4 → e5. They merged cleanly this time, bottom up, with merges rather than rebases, so there were no force-pushes. Keep doing that.
4. **A git slip:** B's `git switch -c … origin/master` failed halfway and left HEAD on the old branch. B repaired it and nothing was lost. B now creates the branch first, then switches, then checks `git branch --show-current`. Everyone should do the same.
5. **Disk:** 4.1 GB free (97%). E5's Experiment 3 heap profile needs a Chromium build (about 720 MB): download it to a scratch folder and delete it the same day.
6. **The main checkout is on `ci-gap1-os-matrix`,** a branch merged in week 3. Its converter venv is out of date. Nobody should switch it from a session (the shared-checkout rule). The project owner may want to move it to `master` by hand when no session is using it.
7. **macOS jobs keep getting cancelled** for runner capacity. That's harmless now it isn't required, but a converter PR's macOS result still has to be read before it is called ready.

## What this means for week 5
- **M2 sign-off this week** (plan §9.1). It needs:
  - E5's "done when": an exact all-shape average of Experiment 3 with flat memory, heap profile attached;
  - E7's "done when": every Experiment 1 case passes, averages included, with the report attached.

  The averages split in two: A takes the index sets, groups and FFT fields; B takes the slicer strips and squares, which run through B's own display code.
- **U1 moves to B** (from A's week 6): A's week is full with E5, E7 and the sign-off, and B is ahead. With U1 done in week 5, A starts U2 in week 6 and B starts U3. The U6 editor and legend follow on U1.
- **C starts P1:** versioning, and one-file executables built by Actions on three systems.
- **Groups and tracks in E7:** group counts are covered (U6). The three golden centres of mass are already checked by the converter (`test_poly2mask.py`). The viewer's check of them moves to U4, when the viewer first reads tracks.

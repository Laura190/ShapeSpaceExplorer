# Week 8 review

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-26.
- **Reviewed:** `master` at `ef6709d` (PRs #121 to #135), the week-8 briefs and logs in `briefs/week-08/`, and the CI runs. No PR is open.

## Verdict: week 8 is complete; everything that needs no client is done or planned

Every task in the A, B and C briefs is merged. The client was away all week, and nothing waited on them, as planned. One thing came in that no brief had: the **rectangle selection** (#130, #135). The §8 dry run found it missing, and the project owner asked for it.

| Ticket | Owner | State |
|---|---|---|
| **R3**, error paths | A | **Done** (#123). Every path has a Playwright test on a copy of the fixture, broken inside the test. The sha256 check runs once per file, at its first read: about 0.4-0.9 s once per open on Experiment 3, overlapped with the average. C's review added two states the converter really leaves: a bundle converted again while open, and a killed run's `.tmp` folder. CI's Firefox found a real difference: it reports a vanished file as `AbortError` |
| **Experiment 3 performance pass** | A | **Done** (#124, `briefs/week-08/exp3-performance.md`). `npm run perf` times each step on the page's own clock and fails on any network request. Quiet machine: open 0.66 s, all-shape average 3.96 s, Slicer 5 × 5 1.49 s, Track Viewer 382 ms. Outline cache peak 3.9 of 64 MiB. Page process peaks at 932-1,010 MiB |
| **§8 dry run** | A | **Done** (`briefs/week-08/acceptance-dry-run.md`). Seven of ten lines can be shown today. Its one gap of ours, the rectangle selection, is now built |
| **P3**, viewer guide pages | A | **Done** (#125). Four pages at `/viewer-guide/`. The docs site's search was empty on the live site; that's fixed, and CI now checks the index |
| **Client message** | A | **Done** (`briefs/week-08/client-return.md`): five tasks, about 1 h 15 plus the conversion day |
| **U4**, the checks without the client | B | **Done** (#126). Experiment 3 checked by a repeatable test: 112 stack labels from 1 to 114, the 5 duplicate pairs, and entry 100, which MATLAB draws wrongly. The shape-space background moved to a canvas, so a frame step went from 300 ms to 67-83 ms. "Open its track" has an e2e test |
| **R1**, limits and warnings | B | **Done** (#129). The dialog gives seconds and MB, with "Run it", a fixed-seed sample of about 1 s, or "Cancel". The projection was within 10% of measured times, on a quiet machine. The outline budget comes from `deviceMemory`. The 4 GB device check waits for R4 |
| **R5**, accessibility | B | **Done** (#131). Keyboard operation, an Okabe-Ito palette, and axe-core: **no violations of any rating** in Chromium, Firefox and WebKit. Two Escape bugs fixed: Escape in a dialog also cleared the Explorer's selection |
| **P3**, format spec | C | **Done** (#122). Built from `BUNDLE_FORMAT.md` by a script; CI fails if the copies drift. A numpy reading example, tested |
| **P5**, licence texts | C | **Done** (#128, #133). Drafts for all three systems, made by `gather_licences.py`; a decision note. The project owner's answer is recorded as **yes to the executables** (2026-12-25) |
| **C4**, Experiment 3 with the executable | C | **Done**: about 5 min on a loaded machine, 541-572 MB peak memory, and a bundle **byte-identical** to the development converter's |

The client's tasks are unchanged and still waiting: U2's three selections, U4's behaviour, the Windows conversion (P1), the optional 3 × 7 export. All are in `client-return.md`.

### The acceptance checklist (§8) after week 8

| # | Line (short) | Can we show it without the client? |
|---|---|---|
| 1 | Experiment 3 opens from a folder, from Pages | Yes, on the local production build; **not yet against the Pages URL** (A, week 9) |
| 2 | Lasso and rectangle, exact average, a warning when slow | **Yes** (#129, #130) |
| 3 | Space Slicer matches MATLAB on Experiment 1 | **Yes** |
| 4 | Track Viewer; Experiment 3 labels 1-114 | **Yes** (#126); the behaviour check is the client's |
| 5 | Colour by any scalar feature | **Yes** |
| 6 | Outline memory within budget; warnings name their unit | **Yes** on this machine; an 8 GB machine (the smallest available) is R4's |
| 7 | No request carries bundle data off the machine | **Yes**: `npm run perf` fails on any request |
| 8 | Golden validation passes | **Yes** for Experiment 1; MATLAB's side of U2 is the client's. **Experiment 3 has no reference** (C, week 9) |
| 9 | Chrome, Edge, Firefox, Safari, the minimum spec | Playwright's three engines only. **Real browsers in CI** (B, week 9); the client's laptop and an 8 GB machine stay with R4 |
| 10 | A non-developer converts with the packaged converter | No: the client (P1) |

## Checked today, on `master` `ef6709d`
- **Viewer:** typecheck and lint clean, build OK. **577 unit tests passed** in 51 files, with `SSE_EXAMPLE_DATA` set.
- **`npm run validate`** on `bundles/exp1` with the golden file and the client's 23 December group CSV: **36 passed, 0 failed, 0 skipped.**
  - My first run gave 35 and 1: I'd passed the client's broken 22 December CSV, the one counting 928 shapes (Q11). Both files are named `4_Table_Group_Histograms.csv`. The README of the data folder should say which is the reference (C, week 9, a line).
- **Converter:** **380 passed, 4 skipped** with the data (3 Windows-only, 1 needs `SSE_EXECUTABLE`); ruff clean over `web/converter`, `web/tools` and `web/schema`.
- **Tools:** 63 passed. The one failure, `test_exempt_files_exist_in_this_repository`, happens only in my `git archive` copy, as before.
- **CI:** the last `master` runs are green, except `cb5197a`: its macOS converter job was cancelled after waiting 15 minutes for a runner. Not code (problem 6).

## Problems found
1. **Three wrong claims got into merged or reviewed text, each fixed the same week.**
   - "regl-scatterplot has no rectangle mode" (the dry run): it has; only its type definitions leave it out.
   - "Python 3.12.16 on every system" (#128): only Linux has it; Windows and macOS have 3.12.10.
   - "R1's projection is a quarter low" (A's review of #129): those timings were taken under load.

   All three were caught by the team, which is good. The common cause is reasoning from one source when the others could be checked: the type file instead of the library's code, the Linux executable instead of all three logs, one run on a busy machine. **From week 9:** a claim about "all systems" or "all browsers" names each one checked; a claim that something is missing names where it was looked for.
2. **Timings on this machine depend on who else is testing.** The same steps were 1.5-2.5× faster when the machine was quiet. `npm run perf` now records the load average and warns. **From week 9:** a timing that goes into a doc, the plan or the guide is taken with a load average under 1 and says so. A run under load is labelled as such, or done again.
3. **CI's Firefox has no WebGL2.** So the Explorer's plot, the lasso, the rectangle and R1's dialog are tested only in Chromium and WebKit, and Firefox's axe run saw the Explorer without its plot. B's week-9 work on real browsers addresses this.
4. **A decision reached A second-hand.** The PyInstaller "yes" is recorded in #128 as the project owner's, but A didn't hear it from them. It's in plan §3 and `licence_policy.toml`. **The project owner should confirm it** (in my message with these briefs). The same goes for A's decision to build Release 1's executables with Python 3.13, which the project owner can overrule. *Both confirmed by the project owner, 2026-12-26.*
5. **Dependabot: 8 open alerts on `master`** (B noticed them):
   - 7 in `activesupport` through `docs/Gemfile.lock`, 1 high. It's the docs site's Jekyll build, nothing that ships, but the lock file is in the repository;
   - 1 medium in `pillow` through `web/converter/requirements-dev.txt`, a development requirement, left out of the executables since #101.

   Both are small and go to A and C this week.
6. **A macOS runner shortage made a `master` run red again** (`cb5197a`), the third time. It isn't required and it isn't code. Left as it is: making it pass when cancelled would hide a real failure. The rule stands: read which job failed first.
7. **A stacked PR was closed by deleting its base branch** (#124, B's log). Each PR now targets `master` directly. **From week 9:** stack only when a PR needs code that isn't merged yet, and retarget it to `master` before its base merges.
8. **Disk: 2.8 GB free** (3.5 GB a week ago). A one-day Chromium (about 720 MB) is no longer a comfortable option, so the real-browser work goes to GitHub's runners, not this machine.

## What this means for week 9
The client is still away. With the project owner (2026-12-26), week 9 takes five pieces of the work that needs no client:
1. **Real browsers in CI** (B): real Chrome and Edge, and real Safari on GitHub's macOS runner, plus a first draft of the minimum spec. Most of R4 without the client's Mac.
2. **`npm run perf -- --url`** (A): one run against the Pages deployment itself, §8 line 1.
3. **The converter guide** (C): every "*to be confirmed*" step that a GitHub Windows or macOS runner can confirm, run there by a test; what's left is what only a person can see (SmartScreen, Gatekeeper).
4. **Release preparation, P5** (A, C): changelog, release notes, release steps, the viewer's licence notices, the architecture plan's status; and the executables on Python 3.13 with their licence texts written by the workflow.
5. **Experiment 3 fidelity** (C): the viewer's averages on Experiment 3 against the numpy port of `shapemean`, read straight from the `.mat` files.

Not this week: the upstream dry run (P6). The project owner left it out.

*Added 2026-12-26 (project owner):* **no 4 GB machine can be tested; the smallest is 8 GB.** R1's done-when and R4 now name 8 GB. The minimum spec states 8 GB as tested and anything smaller as untested. R1's 4 GB code path is tested by faking `deviceMemory` (B).

The briefs are `A-tech-lead.md`, `B-frontend-developer.md` and `C-data-developer.md` in this folder. There is no client brief.

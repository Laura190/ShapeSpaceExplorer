# Week 8 brief: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-25.
- **Your week in one line:** the client is away, so do the work that needs no client. That means R3's error paths, the Experiment 3 performance pass, a dry run of the acceptance checklist and the viewer guide pages. Also write one message that collects everything we need from the client when they're back.

Tickets:
- **R3** (1.5 days, from week 9);
- the **Experiment 3 performance pass** (1.5 days, from week 10);
- the **§8 dry run** (half a day);
- **P3**, the viewer pages (1 day);
- the client message;
- reviews.

About 5 days. Read `week-07-review.md` first.

## How we work (unchanged since week 7)
- **PRs:** you push your own branches and open your own PRs; the project owner merges.
- **Branches don't need to be up to date** with `master` to merge.
- **A failed `master` run** is fixed first, by the author of the last merge. Read which job failed first: a macOS job that never got a runner isn't a code failure (review problem 4).
- **Reviewers: name one in each PR, and wait.** The project owner merges only after that reviewer's approving comment (review problem 2).
- **Records:** log entries go in the work's PR, plus one records PR at the end of the week.
- **Flaky tests:** a test that fails once and then passes goes in your log, with its name and output (review problem 3).
- **Git outside the sandbox:** run branch creation, upstream changes and pushes outside the sandbox; `.git/config.lock` is the sandbox's placeholder.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `d14c1f5` or later |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 R3, P3, P4; §7.1 (scale and performance); §8 (acceptance checklist); §9.3 (risks) |
| Error handling so far | `src/data/folder-check.ts`, `bundle.ts`, `local-folder.ts`, `fs-source.node.ts`; the manifest's sha256 per file (`BUNDLE_FORMAT.md`); the e2e specs `open-bundle`, `app-shell` |
| Monitoring | Your R2: `status/monitor.ts`, `components/StatusStrip.tsx` (frame rate, activity) |
| Data | `SSE_EXAMPLE_DATA=/home/camdu/Documents/sse_example_data` (`bundles/exp1`, `bundles/exp3`) |
| Docs | `docs/` (Jekyll; the converter pages are C's: `docs/converter*.markdown`) |
| Your log | `briefs/week-08/A-engineering-log.md` (create it) |

Disk: 3.5 GB free.

## Days 1-2: R3, error paths
Plan R3. Its done when: "each path has a Playwright test using the fixture". First list what already has a test and what doesn't, in your log.
- **A file that can't be read any more:** it was moved, deleted, or its permission was lost after a reload. That applies to every layer a view reads later: outlines, a feature column, a tracks block. The message names the file and says what to do (open the folder again). The view stays usable, and nothing is left half-drawn.
- **Wrong bundle version:** a newer `format_version` than the viewer knows, and an older one. Each gets one plain message that names both versions.
- **Missing optional layers:** for example a bundle without `tracks/` or `features/`. The tab is disabled, with the reason as its tooltip, not an error. C's converter can write such bundles (`--subset-tracks`, or a format mix).
- **A corrupt chunk caught by sha256:** when a read file's hash doesn't match the manifest. Decide where the check runs: on every read, or once per file, and what it costs on Experiment 3's outlines. Record the decision and its timing in your log and the plan's R3 row.
- **Tests:** build the broken bundles in the test from the fixture, as C's contract test does. Don't commit broken copies.

## Days 2-4: the Experiment 3 performance pass
This is plan §7.1's "scale and performance" layer, which has never been scripted, and §8's memory line ("Outline memory never exceeds the configured budget (heap profile on Experiment 3)").
1. **A script,** `npm run perf -- --bundle <exp3>`. It drives the built app in Playwright, prints a table and writes JSON. It measures:
   - the time to open the bundle;
   - the frame rate while panning (your R2 monitor);
   - the average of all 37,818 shapes, from the lasso to the drawing;
   - choosing a feature, the first time and after that;
   - the Slicer's strips at 5 × 5;
   - the Track Viewer's first showing (B measured 1.25-1.52 s).

   It needs the data, so it isn't in CI. Run it on WebKit here.
2. **The heap profile:** outline memory against the cache's budget, during the whole-selection average and the overlay. WebKit can't report heap size to a page.
   - If that number can't be had any other way, ask the project owner whether to install Chromium for one day (about 720 MB; 3.5 GB is free). Delete it the same day.
   - Record the numbers in `briefs/week-08/exp3-performance.md`, with the machine.
3. **Weekly from now on:** the plan says weekly from M3. Add the script to the plan's §7.1 row, so each week's review can rerun it.
4. **Anything over a second that feels stuck** goes in your log with a suggestion; don't fix it this week. The obvious candidate is the Track Viewer's background path.

## Day 4: a dry run of the §8 acceptance checklist
For each of §8's ten lines, write in `briefs/week-08/acceptance-dry-run.md`:
- what proves it;
- whether we can show it today without the client;
- what's missing, and whose it is.

Examples:
- "No request carries bundle data off the machine": the #65 Playwright test, plus a DevTools network log on Experiment 3;
- "Works in … Safari": R4, which needs the client's Mac.

This becomes the P4 checklist, so the client's UAT in weeks 10-11 has no surprises.

## Day 5: the viewer half of P3, and the client message
- **Viewer guide pages** in `docs/`, beside C's converter pages and in their style:
  - opening a bundle folder (picker, drag-and-drop, recent folders in Chrome and Edge);
  - each view in a few lines;
  - which browser to use for large bundles;
  - limits.

  Mark anything that waits on R4's device measurements "to be confirmed after R4". C reviews.
- **One message to the client,** `briefs/week-08/client-return.md`, for the project owner to send when the client is back. It lists in order everything we need, with the time each takes:
  1. U2's three selections (send the files again);
  2. the Track Viewer's behaviour, against `CellTrackViewer.m`;
  3. the optional 3 × 7 Slicer export;
  4. the week-9 Windows conversion day, or the first day they can;
  5. a first look at U5's feature colouring.

  Keep it short and in plain words, like the earlier client briefs.

## Throughout
- **Review:**
  - B's R1 and R5;
  - C's format-spec page;
  - C's licence texts, together with the project owner's PyInstaller decision (plan §3).
- **The plan's risks table (§9.3)** now has a row for the client's time (added with these briefs). Keep its mitigation up to date if the plan changes.

## End of week 8, you should have
- [ ] R3 merged: every error path with a Playwright test on the fixture; the sha256 decision in the plan
- [ ] `npm run perf` and `exp3-performance.md`, with the heap profile against the budget; §7.1 updated
- [ ] `acceptance-dry-run.md`, all ten lines
- [ ] The viewer guide pages drafted, reviewed by C
- [ ] `client-return.md`, ready to send
- [ ] Your log, and one records PR at the end of the week

# Week 10 brief: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-27.
- **Your week in one line:** the client is still away. Rehearse the release, so that release day is one hour after the client signs off, and bring the records the client and the architecture plan read up to date.

Tasks:
- `npm run perf` to the painted frame (half a day);
- the **release rehearsal** (1.5 days);
- `WEB_VIEWER_PLAN.md`'s status (half a day);
- `client-return.md` brought up to date (half a day);
- reviews (1 day).

**About 4 days. That's deliberate:** Release 1's no-client work is nearly done (`week-09-review.md`). Don't fill the spare day with new features. Use it to read the weekly real-browser and master runs, and to answer B and C quickly.

## How we work (unchanged from week 9, plus one rule)
- **PRs:** you push your own branches and open your own PRs; the project owner merges.
- **Branches don't need to be up to date** with `master` to merge.
- **A failed `master` run** is fixed first, by the author of the last merge. Read which job failed first. A macOS job cancelled with no steps run never got a runner: rerun that one job (review problem 2).
- **Reviewers: name one in each PR, and wait** for their approving comment. A PR that spans two people's areas names both (review problem 5).
- **Records:** log entries go in the work's PR, plus one records PR at the end of the week.
- **Flaky tests:** a test that fails once and then passes goes in your log, with its name and output.
- **Git outside the sandbox:** `git switch --no-track -c <branch> <start>`, and push by name.
- **Name what you checked;** **timings on a quiet machine** (load under 0.8 before each run, as you and B used in week 9), **to the painted frame** (review problem 4); **target `master`.**
- *New:* **a claim passed on from a log says whether it was checked.** That applies to briefs too, mine included (review problem 1).

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `2ac3f47` or later |
| Release | `web/RELEASING.md` (its dry run of 2026-12-26 at the end), `web/CHANGELOG.md`, `briefs/week-09/release-notes-draft.md` |
| Executables | `.github/workflows/executables.yml` (the `release` input), C's licence work |
| Performance | `web/viewer/scripts/perf.mjs`, `briefs/week-08/exp3-performance.md`, `briefs/week-09/overlay-read-path.md` |
| Architecture status | `briefs/week-09/architecture-status-draft.md` → `WEB_VIEWER_PLAN.md` |
| Client message | `briefs/week-08/client-return.md` (six tasks) |
| Your log | `briefs/week-10/A-engineering-log.md` (create it) |

Disk: **2.7 GB free (98%).** Delete anything you download for a check the same day.

## Day 1: `npm run perf` to the painted frame
B's Track Viewer finding and your overlay note showed that `perf` stopped before the paint, and the paint was most of the wait.
- Every step `perf` times ends at a painted frame (two `requestAnimationFrame`s after the condition), as `overlayPaintedMs` does. Keep the old end point beside it only if a doc still quotes it.
- Rerun Experiment 3 three times on a quiet machine. Update `exp3-performance.md`, and every time in the guide (`docs/viewer_browsers.markdown`) and the plan that came from the old end point. Name each one you changed.

## Days 2-3: the release rehearsal
`RELEASING.md` was dry-run read-only on 2026-12-26. Now go further, up to the edge of publishing anything.
- **Once C's Microsoft changes have merged:** start an executables run with `release=true` on `master` (`workflow_dispatch`). From its three artifacts check:
  - each `--version` line names the commit and Python 3.13.17;
  - each zip holds `THIRD-PARTY-LICENCES.txt`, with no "TO BE CHECKED";
  - the Windows file has Microsoft's text and no UCRT;
  - the sizes are within the guide's table.

  If C's changes haven't merged by day 3, do the rest and note the run as still to do.
- **Every step that publishes nothing:** step 1's version PR prepared on a branch, pushed, and **not opened**. Delete the branch at the end of the week. Its diff shows `1.0.0` in the converter and the viewer, the changelog line and the guide's links. The release notes rendered. Step 6's checks run against the rehearsal's artifacts.
- **No tag, no GitHub release, no draft release.** They are visible outside the team, and P5 does them after sign-off.
- Record in `RELEASING.md`'s dry-run section what you ran, what you couldn't, and how long each step took. **Aim: P5 under an hour.**
- The project owner confirmed **1.0.0 for the converter** on 2026-12-27. `CHANGELOG.md` and `RELEASING.md` already say so; mark it confirmed wherever it says "to confirm".

## Day 4: the architecture plan's status, and the client message
- **`WEB_VIEWER_PLAN.md`:** put in the status from `briefs/week-09/architecture-status-draft.md`, dated "as of week 10, before UAT". Update it for week 9's results (Experiment 3 fidelity, real browsers in CI, the Safari gate). P5 then only changes the date and the release line.
- **`client-return.md`:** read it as the client will, after three weeks away. Check each of the six tasks against `master` today, links included, and add Safari selection to task 6 if it isn't there in plain words. Keep it to one message. Ordered by what unblocks most: U2's selections, the Windows conversion day, the device sheet with Safari, the Track Viewer.

## Reviews
- **B's overlay canvas:** you wrote the proposal. Check the shapes, the order and the exports are unchanged, and the timing is to the painted frame.
- **C's Windows licence changes and the native-library listing.** Name what you read.
- **The weekly `real-browsers.yml` run** on Monday: read it, including Safari's known failure, and log what it said.

## End of week 10, you should have
- [ ] `perf` timing to the painted frame, and the guide's and plan's times updated from it.
- [ ] A `release=true` executables run checked (or noted as waiting on C), and `RELEASING.md`'s rehearsal notes, with P5's expected length.
- [ ] `WEB_VIEWER_PLAN.md` with the status as of week 10.
- [ ] `client-return.md` checked against `master` and ready to send.
- [ ] Reviews of B's and C's PRs; the weekly real-browser run read.
- [ ] Your log, and one records PR.

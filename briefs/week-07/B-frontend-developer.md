# Week 7 brief: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-24.
- **Your week in one line:** finish the Space Slicer (U3) in the first half of the week, then start the Cell Track Viewer (U4), a week earlier than planned.

Tickets: **U3**, finished (its last of 6 days); **U4** (4 days over weeks 7-9; about 2.5 this week); reviews. About 5 days. Read `week-06-review.md` first.

## How we work from this week (project owner, 2026-12-24)
- **You push your own branches and open your own PRs.**
  - Rebase onto `origin/master` first if it moved.
  - Never push another person's branch.
  - Never force-push a branch someone else has pulled.
  - The project owner merges.
- **"Branches up to date" is off on `master`.**
  - Don't update a PR just because another one merged.
  - If a `master` run fails after a merge, the author of the last merge fixes it first.
- **Log entries go in the PR of the work they describe.** Anything else waits for one records PR per person on the last day of the week. Last week's `b-week6-records` (#105) was the right shape; aim for one like it per week, not one per review.
- **A PR that names a reviewer waits for that review** before it's merged.
- **Git and the sandbox:** run git commands that create branches, set upstreams or push outside the sandbox. `.git/config.lock` is the sandbox's placeholder; leave it alone.
- **After any command that commits and pushes,** check `git log -1` and `git status -sb`.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `7b2d1af` or later. Work in `.claude/worktrees/b-frontend` |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 U3 (your week-6 note), U4; §9.2 Q1 (frame position, not time) and Q8 |
| Your U3 | `src/slicer/` (`layout.ts`, `strips.ts`, `strips-state.ts`), `components/SlicerPanel.tsx`, `components/download.ts`, `e2e/slicer.spec.ts` |
| Stack ranges | `parseRanges` / `formatRanges` in `src/data/groups.ts`; U2's own `ranges()` in `src/explorer/export.ts` (A's note on why it couldn't import them) |
| U4 data | `tracks/index.json` and `tracks/raw-*.bin` in `web/schema/BUNDLE_FORMAT.md` (`tracks-index.schema.json`); `points/track.u32`, `points/frame.u16`; the fixture's 18 whole tracks (`web/fixtures/exp1-subset/`) |
| U4 golden | `golden_exp1.json` `tracks` (F5's tracks and their centres of mass) |
| MATLAB | `3-ShapeFeatures/CellTrackViewer.m`: contours `:151-170`, centre of mass (`poly2mask`, mean pixel) `:223-244`, the shape-space path `:211`. Plan §2, G1 and the C2 note: MATLAB's path is wrong for 829 of 836 Experiment 3 tracks, and five (stack, cell) pairs have two entries. The viewer maps by entry and offers both; these are known differences, on purpose |
| Your log | `briefs/week-07/B-engineering-log.md` (create it) |

Disk: 3.6 GB free. Use A's WebKit for Playwright (`~/.cache/ms-playwright/webkit-2413`); don't download Chromium.

## Days 1-2: U3, finished
1. **Equal axes in the store and the URL,** next to `xs`/`ys` (A's review of #98). A reload keeps it.
2. **SVG and PNG export of the figure:** the strips, the scatter, the bounds and the counts, as on screen. Also the group histograms. Use `components/download.ts`.
3. **Other slice counts:**
   - Golden only has 5 × 5. Add a test, on Experiment 1, at a few other counts (1 × 1, 3 × 7, 50 × 50, and one with empty slices). Each square's count must add up to N, each bin must match a direct count from `SCORE`, and each strip reference must be the nearest shape on its axis.
   - **If the client sends the MATLAB export at 3 × 7** (client brief, task 2, optional), both CSVs must diff clean against theirs, as they did at 5 × 5.
4. **Move `parseRanges` and `formatRanges`** into a module with no DOM imports, as you agreed with A. Then `explorer/export.ts` uses them, and its own `ranges()` goes.
5. **Small fixes from your own look in week 6.** Mark U3 done in the plan's U3 row when 1 to 4 are merged.

## Days 3-5: U4, the Cell Track Viewer
Plan U4. Merge it in pieces, as you did U3.
1. **Read the tracks layer:** a reader for `tracks/index.json` and the raw blocks, tested on the fixture (all 18 tracks). Load one block at a time, when a track in it is chosen.
2. **Pick a track by stack and cell:**
   - stack labels shown **as they are in the files** (Experiment 3 has labels 1 to 114 with gaps; plan §8);
   - selecting a point in the Explorer's scatter can open its track.
3. **Two panels:**
   - **The scatter,** with the track's path and the current frame marked. Use the Explorer's scatter or your Slicer canvas, whichever needs less new code, and say which in your log.
   - **The raw contours,** with the centre-of-mass path drawn.
4. **Frames:**
   - a slider, play and pause, and stepping with the arrow keys;
   - the label says "frame 12 of 41", with no time axis, because frames have gaps (Q1).
5. **Tests:**
   - the centres of mass of the golden tracks (the "same 3 tracks as F5") through your reader, against golden;
   - unit tests for the frame state (step, play, end of track);
   - Playwright on the fixture: choose a track, step with the keys, see the label change.

**Done when, for this week:** a track can be chosen and stepped through on Experiment 1, and the golden centres of mass match. U4 finishes in weeks 8-9 with the client's check.

## Throughout
- **Review:** A's CI change (day 1; review it quickly, because every PR after it benefits) and A's U5.
- **Shared code:** U4 is the third view. If it needs a job state like `StripsController` and U2's `AveragePanel`, make the shared base now, as you suggested in your U2 review. If it doesn't, leave them as they are.

## End of week 7, you should have
- [ ] U3 finished: Equal axes in the URL, SVG and PNG export, other slice counts tested, `formatRanges` moved; U3 marked done in the plan
- [ ] U4 started: the tracks reader, track picking, both panels and frame stepping, with the golden centres of mass checked
- [ ] Reviews of A's CI change and U5
- [ ] Your log, with one records PR at the end of the week

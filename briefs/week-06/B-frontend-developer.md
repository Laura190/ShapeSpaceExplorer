# Week 6 brief: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-24.
- **Your week in one line:** build the Space Slicer (U3) on your app shell and your own E6/E7 code: slices and bounds, the blue and green average strips, the grid squares, and the two CSVs, matched against the client's MATLAB files.

Tickets: **U3** (6 days over weeks 6-8; this week the working view and both CSVs), a records PR, reviews. About 5 days. Read `week-05-review.md` first.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `e4ef6ed` or later. Protected: PR, eleven required checks. Work in `.claude/worktrees/b-frontend` |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 U3 (with the restart note), E3's pool rule |
| MATLAB | `4-Shape_Averaging/SpaceSlicer.m`: `compSliceGrouping` (501), `calculateHistos` (385), `calculateAllHistos` (431), `writeToFile` (342), the colours (106-124); `Run_SpaceSlicer.m` |
| Your engine code | `src/engine/slicer.ts` (`sliceAxis`, `gridSquares`), `display.ts` (`slicerDisplay`), `medoid.ts`; E7 `src/validate/averages.ts` (`onePassAverager`), `cases.ts` |
| Your U1 and U6 | `src/store/`, `src/groups/` (colours, editor model), `components/Legend.tsx`, `GroupEditor.tsx`, `src/data/groups.ts` (`squareGroupCounts`, `groupHistogramsCsv`) |
| A's E5 | `src/engine/stream-mean.ts` (`streamShapeMeans`), `restarts.ts` (`RestartCoalescer`) |
| The client's MATLAB outputs | `/home/camdu/Documents/sse_example_data/golden/slicer_exp1_5x5_received_2026-12-23/` (23 files: both CSVs, the figures, including `4_ShapeSlicer_combined_withGroups.eps`, and `SHA256SUMS`) |
| Golden | `golden_exp1.json` `slicer` (bounds, bins, strips, squares) |
| Your log | `briefs/week-06/B-engineering-log.md` (create it) |

Disk: 3.3 GB free. If you need Chromium for e2e, ask the project owner first, and delete it the same day (review problem 6).

## Day 1
- **Records:** push `0a57171` (your closing week-5 log entry, on `week5-log-m2`) as a small PR. The project owner merges it the same day.

## Task: U3, the Space Slicer (days 1-5)
Merge in pieces. Each piece is tested against MATLAB's files before the next starts.
1. **Slices and bounds (day 1-2):** x and y slice counts (default 5 × 5, as `Run_SpaceSlicer`), computed with your `sliceAxis` from the store's points. The slice bound lines are drawn on the scatter. Per-slice counts are shown. Changing a count recomputes at once (no engine work).
2. **Average strips (days 2-3):** one strip of x slices in **blue** and one of y slices in **green**, as MATLAB draws them. Each slice's reference and average come from `streamShapeMeans`, **all slices in one pass**, followed by `slicerDisplay`.
   - Slice-count changes and any drag are **coalesced**: at most one request per animation frame, only the latest kept, cancels at least 100 ms apart (plan U3).
   - A strip shows progress while it computes, and an empty slice shows as empty, not as an error.
3. **Grid squares and histograms (days 3-4):** the square counts, and the per-square group histograms coloured by your MATLAB palette with the legend's "no group".
4. **The two CSVs (day 4-5):** `4_Table_Square_Histograms.csv` (all shapes, `SpaceSlicer.m:92`) and `4_Table_Group_Histograms.csv` (per group, `:149`; your `groupHistogramsCsv`). Both are downloaded from the view.
5. **Tests:**
   - unit tests for the view state (counts, coalescing, empty slices);
   - **both CSVs byte-identical** to the client's files for Experiment 1 at 5 × 5 with siKif1C and siControl. Run that on the real bundle, skipped without the data; the group CSV is already a fixture;
   - Playwright on the fixture: change the counts, see the strips redraw, download both CSVs;
   - a picture check: your strips against the client's figure, by eye. Record in your log what matches and what doesn't (line widths and fonts needn't match).

**Done when, for this week:** on Experiment 1 at 5 × 5, the bins match golden (E7 already checks the numbers; now through the view's own code path), and both CSVs diff clean against the client's. U3's full "done when" includes the averages through the view, and finishes in week 7.

**Next weeks, for planning:** week 7 finishes U3 (other slice counts, exports of the strips as SVG/PNG, polish). Week 8 starts U4, the Track Viewer.

## Throughout
- **Review:** A's U2 pieces. U2 and U3 share the store, the coalescing and the pool, so look for one shared helper where both repeat the same code.
- **Pull before you change a pushed branch.** After any command that commits and pushes, check `git log -1` and `git status -sb` (review problem 5).

## End of week 6, you should have
- [ ] `0a57171` merged
- [ ] U3 slices, bounds, strips and squares merged; strips computed in one pass with coalesced restarts
- [ ] Both CSVs byte-identical to the client's for Experiment 1 at 5 × 5
- [ ] Your log written, with the picture comparison

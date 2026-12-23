# Week 4 brief: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **Your week in one line:** finish and merge the outline cache (E2), then take two pieces off A's path to M2: the groups data layer (U6, without its UI) and the validation harness scaffold (E7) with your E6 cases.

Tickets: **E2** (finish), the E1 review fix, the **U6** data layer, the **E7** scaffold, and X0 (attend). About 5 days. The U6 and E7 pieces move into week 4 from weeks 5-6. A confirms the move in plan §9.1.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `36cbfe1` or later. Protected: PR, eight required checks. Work in your own worktree, `.claude/worktrees/b-frontend` |
| Week-3 review | `briefs/week-04/week-03-review.md` |
| Your E2 branch | `e2-outline-cache` (local, `28e55d0`): `src/data/outline-cache.ts`, 20 tests. Your log: `briefs/week-03/B-engineering-log.md` §5 |
| Your E1 review | `briefs/week-03/B-reviews.md`, finding 1 |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6: E2, E7, U6; §2 G4 |
| Engine and data code | `web/viewer/src/engine/` (your E6), `src/data/source.ts` and `fs-source.node.ts` (A's E1), `src/data/bundle.ts` |
| Group sources | `web/schema/groups.schema.json` and `BUNDLE_FORMAT.md` §9 (`groups.json`); `Utilities/getIndicesForGroup.m` (MATLAB's membership rule); converter `model.py` (`parse_ranges`, `EXPERIMENT1_GROUPS`) |
| References | `golden_exp1.json` `groups` (siKif1C 5,009, siControl 2,836, `reference_index`). The client's Slicer tables and `groups.mat`: `/home/camdu/Documents/sse_example_data/golden/slicer_exp1_5x5_received_2026-12-23/` (see `briefs/week-03/Q11-slicer-csv-check.md`) |
| Fixture | `web/fixtures/` (C's F6) and the 1.1 MB E6 golden fixture (#57) |
| Your log | `briefs/week-04/B-engineering-log.md` (create it) |

Disk is 3.5 GB free. Delete last week's scratch Playwright browsers and npm cache (about 1.2 GB) first.

## Tasks

### 1. E2: finish and merge (1 day, day 1)
- Update `e2-outline-cache` from `master` and open the PR. The data files haven't changed since `f2f1bb1`.
- **E1 finding 1:** in the browser, a file that got shorter after opening gives `RangeError`. It should give `FolderReadError`, as `FsSource` does. Fix it in `local-folder.ts` or `source.ts`, and add the case to the shared suite in `source.test.ts` (A asked for this).
- **Done when (E2):** eviction order, budget and cancellation are tested, plus your slot-or-chunk switch at 32 outlines per chunk. A reviews.

### 2. X0 (done 2026-12-23, partly)
The client agreed decisions 1 and 3-6, including your 40,000-shape limit (decision 6). After reading the engine explainer (`S-averaging-engine.md`, where your E6 results are part of the evidence in §3), the client gave the **go** for the engine on 2026-12-23. Your E7 scaffold runs E6 and U6 cases. A adds the averages in week 5.

### 3. U6 data layer, without the UI (1.5 days)
In `src/state/groups.ts` (or next to `state.ts`; agree with A):
- **Group model:** a name plus stack ranges such as `1-45, 50`. Parse the ranges like the converter's `parse_ranges`, and reject the same bad input.
- **Membership:** follow `getIndicesForGroup.m`. Check how merged labels and duplicate stack/cell labels behave, using your inventory.
- **Sources:** read `groups.json` from a bundle; Experiment 1's defaults; save to and load from `localStorage`; JSON export and import.
- **"No group" and overlaps:** count shapes in no group, and in more than one, as the golden file does (`n_no_group`, `n_in_more_than_one_group`).
- **Done when:** the shape counts per group match the golden file (5,009 and 2,836). The per-square group counts match the client's `4_Table_Group_Histograms.csv` cell for cell, using your E6 slicer bins. That is half of U3's CSV check, early. The UI (editor, legend) stays in week 5-6 with U1.

### 4. E7 scaffold (1 day)
`npm run validate -- --bundle <dir> --golden <json>`: a Node script using A's `FsSource`. It runs every golden case it can through the real engine and prints the maximum error per case, with a non-zero exit on failure. This week it runs your E6 cases:
- references;
- slicer bins;
- display stages, using the comparison rule in plan E7: strict for `afterSign`, `normalised` and `display`; up to the PCA sign for `signTerm`, `theta` and `afterRotation`.

It also runs the U6 group counts. Leave a clear place for A's E4 averages, which A adds in week 5. **Done when:** it passes on `bundles/exp1` with the golden file, and on the fixture in CI.

## End of week 4, you should have
- [ ] E2 merged, with the E1 finding fixed and tested
- [ ] U6 data layer merged: golden group counts and the client's group CSV matched
- [ ] E7 scaffold merged, running E6 and U6 cases on Experiment 1 and in CI
- [ ] Your log written

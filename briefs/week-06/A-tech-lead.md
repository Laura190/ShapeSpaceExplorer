# Week 6 brief: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-24.
- **Your week in one line:** build the Explorer (U2) on B's app shell: the selection's average with its reference shape, the outline overlay, and the exports. Prepare the client's three-selection check for week 7.

Tickets: **U2** (4 days over weeks 6-7; most of it this week), records and the licence decision, the client check set-up, reviews. About 5 days. Read `week-05-review.md` first.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `e4ef6ed` or later. Protected: PR, eleven required checks. Work in your own worktree |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 U2, U5, R1; architecture plan D6 (sampling) |
| The store (U1) | `web/viewer/src/store/` (`store.ts`: its header has the view rules for U2-U6; `selection.ts`, `hash.ts`). Your store-note review: `briefs/week-05/A-engineering-log.md`, "review: B's U1 store design note". It covers `selectedVisible`, `cam=`, `ax=`, and hidden views never resizing to 0 × 0 |
| Explorer panel so far | `src/app.tsx` (the Explorer tab: scatter, shift-drag lasso, Colour-by and the legend), `components/Scatter.tsx` (`colouring` prop, `redraw`) |
| Engine | `src/engine/stream-mean.ts` (`streamShapeMeans`, `sample`), `restarts.ts` (`RestartCoalescer`), `medoid-job.ts` (E6), `engine-tasks.ts`; outline cache `src/data/outline-cache.ts` (E2, for drawing) |
| MATLAB | `InteractiveShapeSlicer.m` (the Explorer it replaces), `4-Shape_Averaging/shapemean.m`, `getCenterCoordinate` (a local function in `InteractiveShapeSlicer.m`) |
| Your log | `briefs/week-06/A-engineering-log.md` (create it) |

Disk: 3.3 GB free (review problem 6).

## Day 1: records and decisions
1. **Merge order:** this week's briefs PR and #93 (your M2 records), both on day 1. They change different lines of the plan. *Update 2026-12-24 (Claude, Opus 5.5, `claude-opus-5-5`):* #93 is merged (`cbae97b`); only the briefs PR is left. Ask B to push `0a57171` (B's closing log entry) as a small PR.
2. **The PyInstaller licence:** read C's proposed entries in `web/tools/licence_policy.toml` and C's three points in `briefs/week-05/C-engineering-log.md`, task 2. Then accept or change them with the project owner, and record the result in plan §3:
   - GPL-2.0-or-later with the bootloader exception fits;
   - the Apache-2.0 run-time hooks make the executables GPL v3 distributions;
   - P5 must ship the bundled packages' licence texts.

   Change `decided_by` from "proposed".
3. **`a-week3-docs`:** three log commits never merged (review problem 2). Decide whether they hold anything else that was lost. Then merge them or drop them, and tell the project owner, so the `a-week3` worktree can go.
4. **Intel Macs:** ask the project owner whether Release 1 needs an Intel macOS executable. If it does, C checks which Intel macOS runner GitHub still offers, since GitHub is retiring them. Record the answer in the P1 row.

## Days 1-5: U2, the Explorer
Plan U2. Build it in this order, merging as you go rather than in one PR at the end:
1. **Selection to average.** On a selection change (coalesced, and cancels at least 100 ms apart), take `selectedVisible`, the selected shapes that pass the filters:
   - its **medoid** as the reference, with E6's job in a worker, with progress. Exact up to 40,000 shapes (X0 decision 6); above that, a fixed-seed sample labelled "approximate (N of M)";
   - its **average** with E5, aligned to that reference.

   The panel shows both shapes, with their indices, N, and "M hidden by filters". Nothing selected gives an empty panel with a hint, not an error.
2. **Outline overlay:** the selected outlines drawn together, capped at **1,000** (plan U2). Above the cap, draw a fixed-seed sample and say so. Read through E2's cache, not E5's stream (plan G4).
3. **Exports:**
   - SVG and PNG of the average panel;
   - CSV of the selected shapes: index, stack, track and frame, with a header naming the bundle (dataset id and revision) and the filter state.

   Export uses MATLAB's 1-based index, and says so in the header, so the client can paste it into MATLAB.
4. **The camera in the hash:** `cam=` in normalised coordinates, as #81 settled. Reopening a saved URL restores the view.
5. **Tests:**
   - unit tests for the panel's state machine (selection, cancel, restart, empty);
   - Playwright on the fixture: lasso, then the average appears, and the CSV round-trips;
   - one Experiment 1 check: the average of a golden index set, chosen in the store, equals E7's result for it.

## Days 4-5: the client's three-selection check, set up for week 7
U2's "done when" includes the client checking three selections against MATLAB. To make that one step for the client:
- **`web/validation/matlab/average_selection.m`:** it reads the U2 CSV, then computes the medoid with `getCenterCoordinate` and the mean with `shapemean`, as `InteractiveShapeSlicer.m` does. It writes one JSON file and one figure. Give it a run guide of a few lines, like F5's.
- **A comparison** in `npm run validate`: `--selection <csv> --matlab <json>`, against the gate.
- **Three proposed selections** for Experiment 1, used unless the client sends their own (client brief):
  - a small lasso region;
  - one stack;
  - a large region of about half the shapes.

## Throughout
- **Review:** B's U3 PRs (B starts on the engine side, then the strips), and C's guide draft and U5 reference values.
- **GitHub issues for M3:** offered for the third week. Either open them on day 1 or record that the logs and PRs are the record and drop it.

## End of week 6, you should have
- [x] #93 merged (`cbae97b`)
- [ ] the week-6 briefs merged on day 1; the PyInstaller licence decision in plan §3; `a-week3-docs` resolved
- [ ] U2: selection → medoid and average, the outline overlay, exports and the camera, merged
- [ ] `average_selection.m` and `validate --selection` ready, with three proposed selections
- [ ] Your log written, with any deviation written back into the plan

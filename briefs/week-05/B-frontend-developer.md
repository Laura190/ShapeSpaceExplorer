# Week 5 brief: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **Your week in one line:** add the slicer averages to the validation harness for the M2 sign-off, then build the app shell (U1), moved to you from A's week 6. Then add the group editor on top of it if there's time.

Tickets: **E7** (slicer strip and square averages), **U1**, the **U6** UI (stretch), and issue **#65**. About 5 days. Read `week-04-review.md` first.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `b7186b4` or later. Protected: PR, eleven required checks. Work in `.claude/worktrees/b-frontend` |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 U1, U3, U6, E7; §9.1 |
| Your E7 scaffold | `web/viewer/src/validate/` (`cases.ts`, `cli.node.ts`), `scripts/validate.mjs` |
| E5 (A) | `src/engine/stream-mean.ts`: `streamShapeMean` today. A lands the many-accumulators version early in the week and tells you its name |
| Your E6 | `src/engine/slicer.ts` (`sliceAxis`, `gridSquares`), `display.ts` (`slicerDisplay`), `medoid.ts` |
| Your U6 data layer | `src/data/groups.ts` (`initialGroups`, `savedGroupsOrNull`, `groupsToJson`, `parseGroupsJson`) |
| App so far | `src/app.tsx`, `main.tsx`, `state.ts` (signals: `load`, `openFolder`), `components/Scatter.tsx`, `data/local-folder.ts` (picker, folder input, drop) |
| Golden | `golden_exp1.json` `slicer.x.slices[]` and `slicer.y.slices[]` (`mean`, then the display stages), and `slicer.squares.cells[]` (`mean`, `normalised`) |
| Your log | `briefs/week-05/B-engineering-log.md` (create it) |

Disk: 4.1 GB free.

## Tasks

### 1. E7: slicer strip and square averages (1 day, days 1-2)
For the M2 sign-off. The display cases today start from MATLAB's mean (`slice.mean`). Now compute the mean as well:
- **x and y strips (5 + 5):** each slice's shapes are aligned to the slice's golden reference and averaged with E5. Compare the result with `mean` within `AVERAGE_TOLERANCE` (1e-5, plan §7.2; A adds the constant).
- **The 25 grid squares:** the same for `squares.cells[].mean`. An empty square stays `[]`.
- **End to end:** run the display stages on **your** mean as well, and compare `display` and `normalised` with the golden values within the gate. Keep the existing strict cases on MATLAB's mean as they are: they test the display code alone.
- Use `streamShapeMean` once per slice if A's one-pass version isn't merged yet, and switch over when it is. The results must be identical either way: a test for that is worth having.
- Fixture mode: the fixture has only 132 shapes, so say which slices and squares it can check, and skip the rest with the reason. *Changed 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B:* the committed outlines (`exp1-subset`'s 132 shapes are numbered differently from Experiment 1; `bam-exp1`'s 565 shapes) covered no non-empty slice or square, so `golden-exp1/` now also holds the outlines of every strip and square of 64 shapes or fewer (135 shapes, 553 KB): CI checks y1 and 9 squares.
- **Done when:** on `bundles/exp1` every strip and square passes, with the largest error reported. A's half (index sets, groups, FFT fields) and yours together leave nothing skipped.

### 2. U1: app shell (3 days)
Plan U1. On day 1, before coding, write a short **store design note** in your log and ask A to review it. It decides how U2-U5 share state:
- what goes in the shared store: the bundle, the selection, filters, groups and colour-by;
- what goes in the URL hash: view settings only, never data or file names;
- how a view gets the selection without copying 37,818 indices on each change.

Then build:
- **Opening a folder:** the picker, drag-and-drop, and the folder input, as today. In Chrome and Edge, offer **recently opened folders** again (stored handles; the browser asks the user's permission each session). If the folder isn't a bundle, give a clear message, as the check page does.
- **Tabs:** Explorer, Space Slicer, Track Viewer, with placeholders for now. A tab whose layer is missing is disabled, with the reason (R3 builds on this).
- **Shared store and URL hash:** reopening the same bundle with a saved URL restores the same view. A hash from another bundle (a different dataset id) is ignored, with a note.
- **Playwright:** open the committed fixture bundle (`web/fixtures/exp1-subset/`), switch tabs, reload with the hash. That also **closes #65** (F6's Playwright follow-up). Run it in WebKit locally; CI runs all three browsers.
- **Done when (plan U1):** reopening the same bundle with a saved URL restores the view, and switching tabs keeps the selection.

### 3. Stretch: the U6 editor and legend (1 day)
On U1: list and edit groups (a name plus stack ranges, through your `parseRanges` and `checkGroups`), with the problem shown next to the field. Also save and forget, JSON export and import, and the legend with "no group". Use a colour order that matches MATLAB's, from the file's group order. The colour-blind-safe option is R5. If time runs out, this moves to week 6 with U3.

## Throughout
- **Pull before you change a pushed branch** (review problem 2). Copilot Autofix commits may be on it.
- Merge order: the slicer cases first (M2 needs them), then U1.

## End of week 5, you should have
- [ ] E7 slicer strip and square averages merged, passing on Experiment 1
- [ ] U1 merged: the URL restores the view, and tabs keep the selection; #65 closed
- [ ] Store design note reviewed by A
- [ ] (Stretch) U6 editor and legend
- [ ] Your log written

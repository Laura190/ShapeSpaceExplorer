# Week 2 brief: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-21.
- **Your week in one line:** your first full week. Get set up, prove local-folder reading in every browser (L1), build the worker pool (E3), and write down how the MATLAB Slicer and Track Viewer behave.

Tickets: **L1** (#15) and **E3**, plus the behaviour inventory carried over from the week-1 brief (it wasn't started). About 5 days. Release 1 is **local data only** (decided 2026-12-21), so L1 is now the only way data gets into the viewer: it matters more than before.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `7a38547` or later. Branch per ticket, PR to `master`; the project owner pushes and opens PRs. Put `Closes #15` in L1's PR |
| Plans | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §3 (Browsers row), §6 (L1, E1, E3, E6, U3, U4, U6), §9.3 (browser risks); `WEB_VIEWER_PLAN.md` §3.5-3.6 |
| Week-1 brief (background and the inventory task) | `briefs/week-01/B-frontend-developer.md` |
| Set-up | `web/README.md` (Node 24, `npm ci` in `web/viewer`, Playwright browsers) |
| Viewer code | `web/viewer/` (Vite, TypeScript strict, Vitest, Playwright with Chromium, Firefox and WebKit) |
| Bundle format | `web/schema/BUNDLE_FORMAT.md` §1 and §3 (what a bundle folder looks like) |
| MATLAB sources for the inventory | `4-Shape_Averaging/SpaceSlicer.m`, `4-Shape_Averaging/Run_SpaceSlicer.m`, `UiComponents/guiShapeSlicer.m`; `3-ShapeFeatures/CellTrackViewer.m`; `Utilities/getIndicesForGroup.m` |
| Facts already found (read before the inventory) | Implementation plan §2 (G1-G7 and "Smaller points": the Explorer's SCORE-match lookup, the Track Viewer's wrong paths in Experiment 3, duplicate stack/cell labels); A's week-1 log `briefs/week-01/A-engineering-log.md`, "MATLAB behaviour the web port must copy" (the Slicer conjugates its average; grid-square reference rule) |
| Real bundles (from about day 2-3) | `/home/camdu/Documents/sse_example_data/bundles/exp1/` and `.../exp3/`, written by C |
| Your log | `briefs/week-02/B-engineering-log.md` (create it; record decisions, measurements and surprises as you go) |

**No Mac for now** (Q10): Safari is covered by WebKit in Playwright, labelled as such. Real Safari is tested in R4, around weeks 6-7.

## Tasks

### 1. Set-up (half a day)
Follow `web/README.md`; run `npm test`, `npm run lint`, `npm run typecheck` and the Playwright tests in all three engines.

### 2. L1: local-folder reading (about 1.5 days, from day 1)
Module `web/viewer/src/data/local-folder.ts`, as described in the week-1 brief, task 3:
- Chrome and Edge: `showDirectoryPicker()`, lazy reads with `getFile()` and `File.slice()`.
- Firefox and Safari: `<input type="file" webkitdirectory>` and drag-and-drop (`webkitGetAsEntry()`).
- One interface: `listFiles()`, `readFile(path)`, `readRange(path, start, end)`, each with an `AbortSignal`. A builds E1's `LocalDirSource` on it in week 4.
- Test first on a dummy bundle (`web/viewer/scripts/make-dummy-bundle.mjs`, output under git-ignored `bundles/`), then on C's real Experiment 3 bundle once it exists.
- Measure per browser: list time, time to read one 4 MB file, that reading one file doesn't load the others, and that no network request is made.
- **Done when (L1):** the Experiment 3 bundle opens from disk in Chrome, Edge, Firefox and WebKit, with no network requests, and the capability table is in the PR. If the full Experiment 3 bundle isn't ready by Friday, use its points layer and finish the check early in week 3.

### 3. E3: worker pool (about 2 days)
- `web/viewer/src/workers/pool.ts`: `hardwareConcurrency − 1` workers, capped at 8 (at least 1); a job API that returns a promise, reports progress and can be cancelled; transferable `ArrayBuffer`s so chunks aren't copied.
- Unit tests in Vitest with a test worker; one Playwright test that runs a job in each browser.
- **Done when (E3):** cancelling a running job frees its workers within 100 ms (measured in a test).

### 4. Behaviour inventory (about 1 day, time-boxed)
`web/viewer/docs/matlab-behaviour.md`, exactly as the week-1 brief's task 2 describes (Slicer options, bin rule, reference and display rules, outputs and colours, group colouring; Track Viewer picking, plots, slider, centre of mass). Start from the facts already found (above) rather than rediscovering them. This becomes your checklist for U3 and U4.

## End of week 2, you should have
- [ ] Environment working; all three Playwright engines pass
- [ ] L1 PR with the capability table (Experiment 3 check may finish early in week 3)
- [ ] E3 PR with the cancellation test
- [ ] `matlab-behaviour.md` PR, reviewed by A
- [ ] Your log written

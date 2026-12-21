# Week 1 brief: B, front-end developer

**Your week in one line:** learn the MATLAB views you will port, and prove that the app can read a local folder lazily in all four browsers, so you start week 2 at full speed.

The schedule (`WEB_VIEWER_IMPLEMENTATION_PLAN.md` §9.1) has your tickets starting in week 2 (L1, then E3). This brief makes week 1 useful if you are available: onboarding, a behaviour inventory of the views you will own (U3 Space Slicer, U4 Track Viewer), and groundwork for **L1**. If you join in week 2, treat this as your first two or three days.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`. A merges the plans to the fork's `master` on day 1; work on a feature branch per ticket with a PR to `master` |
| Plans | `WEB_VIEWER_PLAN.md` §3.3-3.6 (front end, limits, data sources); `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §2 (G1-G7), §3 (technical defaults and browser notes), §6 (your tickets: L1, E3, E6, U3, U4, U6, R1, R4, R5) |
| Viewer code | `web/viewer/` (A scaffolds it on day 2: Vite, TypeScript strict, Vitest, Playwright) |
| Set-up instructions | `web/README.md` (C writes them on day 1) |
| Space Slicer in MATLAB | `4-Shape_Averaging/SpaceSlicer.m` (556 lines), launched by `4-Shape_Averaging/Run_SpaceSlicer.m`; options dialog `UiComponents/guiShapeSlicer.m` |
| Track Viewer in MATLAB | `3-ShapeFeatures/CellTrackViewer.m` (539 lines) with `CellTrackViewer.fig` |
| Group selection | `Utilities/getIndicesForGroup.m`; group editor GUIs `UiComponents/GroupMaking.m` and `GroupMakingNEW.m` |
| User docs for these tools | `docs/inspect_shape_space.markdown`, `docs/display_shape_features.markdown`, `docs/group_analysis.markdown`, and the images under `docs/assets/` |
| Example data | Not needed this week; the first real bundle arrives in week 3 (C3/C4). For reference, Experiment 1 is on the CAMDU development machine at `/home/camdu/Documents/sse_example_data/experiment1/extracted/`, and both experiments are at `https://zenodo.org/records/14999396` |

## Tasks

### 1. Onboarding (half a day)
- Read both plans, focusing on the sections above. Note anything unclear and bring it to A.
- Set up your machine from `web/README.md` once it exists (day 2). Run `npm test` and the Playwright tests in all three engines (Chromium, Firefox, WebKit).
- Find out whether you, or someone on the team, has a **Mac** for real Safari testing. Tell A by day 4; A raises it with the client on day 5. *Update 2026-12-21 (Claude (Opus 5.5, `claude-opus-5-5`), working as C): the client has a Mac the team can use. Ask the client to book it.*

### 2. Behaviour inventory of the Slicer and Track Viewer (one day, time-boxed)
Write `web/viewer/docs/matlab-behaviour.md`. For each view, list every input, control and output, with file and line references. This becomes the checklist for U3 and U4. Cover at least the following.

**Space Slicer:**
- The options it takes: x and y slice counts, equal axes, groups on or off.
- How bins are made: `compSliceGrouping`, lines 501-513. The bounds are `linspace(min, max, n+1)`, and a shape goes in bin *i* when `proj > bounds(i)`.
- How each slice's reference shape is chosen (`min normproj_d`, lines 465-483) and its display normalisation (PCA, sign flip, 45°, scale; lines 484-489).
- Every figure it produces and the CSV files it writes (`writeToFile`, `write2HistOverview`, `Square_Histograms`), plus the colours (blue x `[138 164 208]/255`, green y `[167 188 68]/255`, orange points `[237 94 48]/255`).
- Group colouring: the `jet` colour map, reversed and darkened (lines 104-130), and the grey "no group" points.

**Track Viewer:**
- How a track is picked (stack pop-up, then cell).
- The two plots: the shape-space path with the current frame, and the raw contours with the centre-of-mass path.
- The slider's behaviour, including the single-frame case (lines 173-183).
- How the centre of mass is computed (`poly2mask`, lines 151-170).
- Which files it loads (lines 261 onwards).

Flag anything the web version should deliberately do differently, for example the exact-SCORE-match selection bug noted in implementation plan §2.

### 3. L1 groundwork: lazy local-folder reading (from day 3, about 1.5 days)
Build it as a small module, `web/viewer/src/data/local-folder.ts`, with a throwaway test page. The full L1 acceptance test (opening the Experiment 3 bundle) happens in week 2-3, when C's converter produces one.

- **Chrome and Edge:** `window.showDirectoryPicker()`, then walk the handles lazily and read files with `getFile()` and `File.slice()`.
- **Firefox and Safari:** `<input type="file" webkitdirectory>`, plus drag-and-drop of a folder (`DataTransferItem.webkitGetAsEntry()`, walking `FileSystemDirectoryEntry`). Both give `File` objects; read slices on demand.
- **One interface for both paths:** `listFiles()`, `readFile(path)` and `readRange(path, start, end)`, each taking an `AbortSignal`. A will build `LocalDirSource` (E1) on top of this in week 4.
- **Test folder:** a script `web/viewer/scripts/make-dummy-bundle.mjs` writes a folder shaped like a bundle (a `manifest.json` plus 40 files of 4 MB of random bytes under `shapes/`). Never commit its output: put it under `bundles/`, which is git-ignored.
- **Measure in each of the four browsers:** time to list the folder; time to read one 4 MB file; that reading one file does *not* load the others (check memory in the browser's task manager or devtools); and that no network request is made (devtools Network tab).
- **Done when:** a short capability table (browser, version, method, list time, read time, memory behaviour, quirks) is in the PR description. Safari is in the table if a Mac is available; otherwise mark it "pending Mac". *Decided 2026-12-21 (project owner, plan Q10; recorded by Claude (Opus 5.5, `claude-opus-5-5`), working as A):* there is no Mac for now, so fill the Safari column from WebKit in Playwright, labelled as such, and mark real Safari "pending R4".

## End of week 1, you should have
- [ ] Environment working; tests pass in all three Playwright engines
- [ ] `matlab-behaviour.md` PR open, reviewed by A
- [ ] `local-folder.ts` prototype with the capability table (Safari pending if there is no Mac)
- [ ] Mac availability reported to A

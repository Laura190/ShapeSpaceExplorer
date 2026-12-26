# Dry run of the Release 1 acceptance checklist (plan §8)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-25 (week 8; the client is away).
- **What:** for each of §8's ten lines, what proves it, whether we can show it today without the client, and what's missing and whose it is. This becomes P4's checklist, so the client's UAT in weeks 10-11 has no surprises.
- **State checked:** `master` at `d14c1f5`, plus my open PRs #123 (R3) and #124 (`npm run perf`). Golden validation was rerun today. The Experiment 3 numbers are from `exp3-performance.md`.

## Summary
| # | Line (short) | Proof exists | Showable today without the client | Missing (owner) |
|---|---|---|---|---|
| 1 | Experiment 3 opens from a local folder, from the app on Pages; points load whole | Mostly | **Yes**, but on the local build | A run against the Pages URL itself (A) |
| 2 | Lasso **and brush**, exact average, warning when slow | Partly | Lasso and exact average: **yes** | ~~No brush tool~~ *Brush built the same day, #130 (the project owner asked for it)*; the warning is R1 (B) |
| 3 | Space Slicer matches MATLAB on Experiment 1 | Yes | **Yes** | The optional 3 × 7 export (client) |
| 4 | Track Viewer; Experiment 3 stack labels 1-114 as in the files | Mostly | **Yes** | Experiment 3 label check (B, this week); behaviour against `CellTrackViewer.m` (client) |
| 5 | Colouring by any scalar feature | Yes | **Yes** | The client's first look (U5) is wanted but not required by this line |
| 6 | Outline memory within budget (heap profile); warnings name their unit | Half | Memory: **yes** | Warnings are R1's (B); a profile on the 4 GB machine (R4, B) |
| 7 | No request carries bundle data off the machine | Mostly | **Yes** | The DevTools log in the client's own browser at UAT (all, P4) |
| 8 | Golden validation passes | Yes | **Yes** | U2's three selections in MATLAB (client) |
| 9 | Works in Chrome, Edge, Firefox, Safari and on the minimum spec | Partly | Playwright engines only | R4: real Safari on the client's Mac, Edge, the 4 GB machine, the minimum spec (B, client's Mac) |
| 10 | A non-developer converts Experiment 1 with the packaged converter and opens it | No | **No** | The week-9 Windows day, or the first week the client is back (client, C) |

**Seven of ten can be shown today, in part or in full. Three need the client:** 9 (their Mac), 10 (their conversion), and the MATLAB side of 8. One gap is ours and wasn't on any list until today: **brush selection (line 2).**

## Line by line

### 1. Experiment 3 (37,818 shapes) opens from a local folder, from the app deployed on Pages; the point table loads whole (R1)
- **Proof:**
  - `npm run perf` opens Experiment 3 from its folder in about 1.2 s (read 85-156 ms, drawn 873-947 ms), all 37,818 points, on the production build served by `vite preview`;
  - `open-bundle.spec.ts`'s Experiment 3 test (`SSE_EXP3_BUNDLE`, development machine only);
  - the Pages deployment builds the same `dist/` on every `master` push.
- **Today:** yes, on the local production build. Not yet scripted against the Pages URL itself.
- *Shown 2026-12-26 (A, week 9):* `npm run perf -- --url https://laura190.github.io/ShapeSpaceExplorer/viewer/`, three runs on `master` `6f51c64`: Experiment 3 opens in 0.43 s (median), every step within the noise of the local build's, and no request after the app loads (`exp3-performance.md`, "Week 9: the Pages deployment").
- **Missing:**
  - **A:** let `npm run perf` take `--url` (the Pages site), and run it once against the deployment before P4. A small change; week 9.
  - "(R1)" refers to the limits dialog, which is B's and is under way this week. Loading the point table whole needs no R1 work: it already does.

### 2. Lasso and brush selection with an average shape; exact over all selected shapes, with a warning when the projected time is long (G4)
- **Proof:**
  - **Lasso and average:** `explorer.spec.ts` (lasso, average, reference, CSV round trip).
  - **Exact:** the average is always exact (streamed, plan G4), and the medoid is exact up to 40,000 shapes (X0 decision 6). Experiment 3's 37,818 is under that, so it is exact at every size we have. `npm run perf`: all 37,818 shapes in 5.0-5.7 s in WebKit.
  - **Agreement with MATLAB:** line 8.
- **Today:** the lasso and the exact average, yes.
- **Missing:**
  - **Brush: there is no brush tool.** The store has a `'brush'` selection origin, but nothing sets it; the only way to select on the plot is the shift-drag lasso. MATLAB's Interactive Shape Slicer uses MATLAB's brushing tool. **A** decides with the project owner, in week 9:
    *Updated 2026-12-25 by Claude (Opus 5.5, `claude-opus-5-5`) as A: the project owner chose the rectangle brush. It's in #130, and it took a few lines, not half a day: regl-scatterplot 1.16 **does** have a rectangle mode (`lassoType: 'rectangle'`). Only its type definitions leave it out, which is how I missed it below.*
    - either a rectangle brush on the scatter (about half a day; regl-scatterplot has no rectangle mode, so it would be a drawn rectangle turned into a selection);
    - or the line reads "lasso selection", if the client confirms they only ever brushed freehand regions. This question is not in `client-return.md`, which keeps to its five items; the project owner can ask it in passing.
  - **The warning when the projected time is long:** R1 (B), this week and next.

### 3. Space Slicer with configurable slices, per-slice averages, square histograms and group colouring; matches MATLAB on Experiment 1
- **Proof:**
  - `slicer.spec.ts` (slice counts, strips that redraw, both CSVs, SVG and PNG);
  - golden validation (line 8) covers every strip and square of the 5 × 5 slicing against MATLAB, plus the group histograms against the client's `4_Table_Group_Histograms.csv`;
  - U3 is marked done in the plan.
- **Today:** yes.
- **Missing:** the optional 3 × 7 export from the client, a second slicing to compare. Not required by the line; it is item 3 of `client-return.md`.

### 4. Cell Track Viewer with a time slider, shape-space path and raw contours; Experiment 3 stack labels 1-114 shown as in the files
- **Proof:**
  - `tracks.spec.ts` (choose by stack and cell, keys, buttons, slider, play, the URL);
  - U4's golden centres of mass, which match MATLAB for all three golden tracks after `Math.fround` (#112);
  - the Track Viewer opens on Experiment 3 in 0.5-0.6 s (`npm run perf`).
- **Today:** yes, on the fixture and on Experiment 3.
- **Missing:**
  - **B (this week):** the Experiment 3 check that the Stack list shows the labels as in the files (1-114, with gaps), and the "Open its track" test. Both are in B's brief.
  - **Client:** behaviour against `CellTrackViewer.m` (U4's "done when"; item 2 of `client-return.md`).

### 5. Colouring by any scalar shape feature
- **Proof:**
  - `features.spec.ts` (every feature listed, the legend, the clamp, the cyclic map for Orientation, reload);
  - U5 equals C's reference after `Math.fround` for 50 shapes × 6 features;
  - Experiment 3: a feature in about 0.19 s the first time, 0.14 s again.
- **Today:** yes.
- **Missing:** nothing for this line. The client's first look (item 5 of `client-return.md`) is about whether the colours suit them, not whether it works.

### 6. Outline memory never exceeds the configured budget (heap profile on Experiment 3) (R2); every warning names its unit (R3)
- **Proof:**
  - `npm run perf`: the outline cache peaks at **3.9 MiB of its 64 MiB budget** on Experiment 3, and each kept outline is a copy, so its bytes are counted truly;
  - the page process's RSS, from `/proc`, is 440 MiB opened and peaks at 915-973 MiB over two all-shape averages and overlays, without growing from one to the next;
  - E5's Chromium profile showed the stream's memory flat with selection size.
- **Today:** the memory half, yes.
- **Missing:**
  - **"Every warning names its unit":** the warnings are R1's (memory in MB, time in s), so B's R1 is where this gets proved. A checks it in R1's review. R3's messages are errors, not quantities; none gives a number without its unit.
  - **B (R4):** the same profile on the 4 GB machine, with R1's 50 MB budget for 4 GB. The page process at about 1 GB after an average is the figure to watch there (`exp3-performance.md`).

### 7. No request carries bundle data off the machine (DevTools network log reviewed) (R4)
- **Proof:**
  - `app-shell.spec.ts` (#65): the fixture opens in Chromium, Firefox and WebKit with no request for bundle data;
  - `open-bundle.spec.ts` records every request too;
  - **`npm run perf` (today) recorded no request at all** after the app loaded, across the whole Experiment 3 run, and now fails if one is made.
- **Today:** yes, in Playwright's WebKit, with a recorded request log instead of DevTools.
- **Missing:** the line says "DevTools network log reviewed". **All (P4):** at UAT, the client opens DevTools' Network tab in their own browser while using Experiment 3, and we read it together. Ten minutes; it goes in the P4 script.

### 8. Golden validation passes (7.2)
- **Proof:** `npm run validate -- --bundle exp1 --golden golden_exp1.json --group-csv 4_Table_Group_Histograms.csv`, **rerun today: 36 passed, 0 failed, 0 skipped**, in 4.8 s. Also, the five golden index sets pass through the whole `validate --selection` path (worst 9.4e-9 against the 1e-5 gate; week 7).
- **Today:** yes.
- **Missing:** U2's three selections run in MATLAB by the client with `average_selection.m`, never yet run anywhere (item 1 of `client-return.md`). Line 8 itself passes without them; U2's "done when" doesn't.

### 9. Works in current desktop Chrome, Edge, Firefox and Safari, and on the documented minimum spec
- **Proof:** CI runs every e2e spec in Playwright's Chromium, Firefox and WebKit on every PR. Here, the whole WebKit suite passes (50 passed, 7 skipped with #123).
- **Today:** only the Playwright engines. Edge is Chromium, but it hasn't been opened. WebKit isn't Safari.
- **Missing:** **R4 (B, weeks 9-10):** real Safari on the client's Mac (plan Q10, so it needs the client), Edge, an integrated-GPU laptop, the 4 GB machine, and the minimum spec written into the guide. The viewer guide pages (this week) mark these points "to be confirmed after R4".

### 10. A non-developer converts Experiment 1 with the packaged converter and opens it
- **Proof:** none yet. Everything is ready: the Windows executable is built and downloaded early (C), the converter pages are on the site, the hand-over checklist is `web/converter/docs/week9-handover.md`.
- **Today:** no. It needs the client.
- **Missing:** **client, C:** the week-9 Windows conversion day, or the first day they're back (item 4 of `client-return.md`). The executable's GitHub artifact expires on 2027-01-08; C rebuilds it from `master` the day before, whatever the date.

## For P4
- **Run before UAT** (developer machine, an hour):
  - `npm run validate` (line 8);
  - `npm run perf` on the Pages URL (lines 1, 6, 7, once `--url` exists);
  - the WebKit e2e suite.
- **With the client** (weeks 10-11):
  - lines 9 and 10;
  - the DevTools log of line 7;
  - a look at each view against MATLAB (lines 2-5).
- **Open before UAT:** ~~brush or no brush (line 2, A)~~ (brush built, #130); R1's warnings (lines 2 and 6, B); R4's matrix (line 9, B).

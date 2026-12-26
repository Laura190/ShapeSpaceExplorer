# Week 8 engineering log: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B. **Started:** 2026-12-25.
- **Brief:** `briefs/week-08/B-frontend-developer.md` (on `week-08-briefs`, commit 6689205).
- **Work:** `.claude/worktrees/b-frontend`, from `master` `d14c1f5`.

## Day 1: U4, everything short of the client's check (branch `b8-u4`)

### Experiment 3, checked (`e2e/u4-exp3.spec.ts`, screenshots in `b-u4-exp3/`)
I made the hand check a development-only Playwright test, like A's E5 heap profile, so that it can be run again. It runs only when `SSE_EXP3_BUNDLE` is set, and it writes its screenshots to `U4_SHOTS_OUT`. Run in WebKit on this machine, it passed.

- **Stack labels:** the Stack list holds the 112 labels from 1 to 114 in file order, and 35 and 110 are missing, as in the files. The test compares the list with `tracks/index.json`.
- **The five (stack, cell) pairs with two entries:** (6, 6), (6, 8), (18, 14), (37, 2) and (49, 4), worked out from the index again, not copied from C's log. For each pair both entries are offered, and each is named by its entry:

  | Pair | Entries offered (as the Cell list names them) | Screenshots |
  |---|---|---|
  | (6, 6) | "1+5+6 (entry 29, 45 frames)", and entry 30 | `02-stack-6-entry-29.jpg`, `-30.jpg` |
  | (6, 8) | entries 34 and 35 | `02-stack-6-entry-34.jpg`, `-35.jpg` |
  | (18, 14) | entries 142 and 143 | `02-stack-18-entry-142.jpg`, `-143.jpg` |
  | (37, 2) | entries 273 and 274 | `02-stack-37-entry-273.jpg`, `-274.jpg` |
  | (49, 4) | entries 372 and 373 | `02-stack-49-entry-372.jpg`, `-373.jpg` |

  Choosing either entry opens it at frame 1, with its own contours, and puts it in the URL (`trk=<id>,0`). MATLAB always opens the first of the two (C's week-1 log).
- **A track MATLAB draws wrongly (plan §2, the C2 note): entry 100,** stack 14, cell 6, 119 frames (`03-c2-stack-14-entry-100.jpg`, frame 60).
  - MATLAB's path for it would be `find(cell_indices == 100)`. In the bundle, `cell_indices` is `points/piece.u32`. Those are **the 100 shapes of entry 94**, not this track's 119.
  - Ours draws this track's own shapes: `points/track.u32` is 99 (0-based) and `points/frame.u16` is 0 to 118 in order for every shape on the path. The path has 119 vertices, as does the centre-of-mass path.
  - MATLAB gets the path right for entries 1-7 only, which is C's 829 of 836.
- `01-entry-1-frame-21.jpg`: the first track after 20 frame steps.

### The shape-space panel with 37,818 points: timed, then redrawn on a canvas
Timed in WebKit, on Experiment 3, by the same test. The first showing is from the tab click to the panel painted (two animation frames after the track's path is in the DOM), three times. A frame step is an arrow key to the new frame painted, 20 times on entry 1.

| | Before (one SVG path) | After (canvas) |
|---|---|---|
| First showing: DOM ready | 84-207 ms | 49-221 ms |
| First showing: painted | **619-1,096 ms** | **395-913 ms** |
| Frame step (median, max) | **300 ms, 300 ms** | **67-83 ms, 141-156 ms** |

Three runs after the change, run alone; the first showing is the slowest of the three each time.

- **The cause:** the DOM was ready within about 0.2 s, so nearly all the time went to painting. A frame step repainted the 37,818-dot path as well, about 300 ms a step, so Play (5 frames a second, 200 ms) couldn't keep up. A's status strip read 11 fps on that tab; afterwards it read 22-39 fps.
- **The change:** the grey background is now drawn on a `<canvas>` under the SVG, with the same mapping as the SVG's `viewBox` with `xMidYMid meet` (`meet`, `viewBoxNumbers` and `drawDots` in `tracks/drawing.ts`). It is drawn once per bundle, and again only when the panel's size changes (a `ResizeObserver`). The path and the current frame stay in the SVG. The canvas has `data-dots`, the number of dots drawn, and the test checks that it is 37,818. Before and after look the same in the screenshots.
- **What is left of a step** isn't the contours panel. I hid it and timed again, and nothing changed (median 83 ms). It is about 2-3 frames, including the 2-frame wait in the measurement. That's well under Play's 200 ms, so I stopped there.
- Unit tests for `meet` (equal axes, centred on the spare side, matching `viewBox`) and for `drawDots` (one arc per finite point, one fill).

### An e2e test for "Open its track" (`e2e/tracks.spec.ts`)
- **How one WebGL point is clicked reliably:**
  1. the test finds the fixture's most isolated point in Node, using the scatter's normalisation (copied, because `src/data/bundle.ts` brings DOM types into the e2e build);
  2. it reopens the page with `cam` in the hash, centred on that point and zoomed so that its nearest neighbour is a quarter of the view away;
  3. it clicks the canvas's centre.

  `cam` is bound to the dataset, so the hash names it (`b=`), and the test goes through `about:blank`: a `goto` that changes only the hash doesn't load the page again.
- **It checks:** "1 selected"; the button named with the shape's stack, cell and frame, from the fixture's files; and, after the click, the Track Viewer tab selected, the Stack and Cell lists, "frame F of N", the current contour's frame, and `trk` in the URL.
- **A failure, written down as the week-7 rule asks:** the first version failed in 1 of 20 runs of the file in WebKit with two workers. It never failed in 15 runs of this test alone. The output:

  ```
  Error: expect(locator).toContainText(expected) failed
  Locator: getByTestId('selection-status')
  Expected pattern: /\b1 selected/
  Received string:  "Nothing selected"
  ```

  Clicking again didn't help. I added a check that printed the hash: `cam=-0.0843,0.5145,3.03` against the `0.4362,0.0120,3.028` asked for. The zoom was right, but the centre had moved by about the distance from the page's corner to the canvas's centre. So the mouse's move from (0, 0) to the click point was taken as a pan.
  - **Fix:** move the mouse to the centre first, then click without moving. The test now also checks that the camera is still centred on the point (within 1e-3) after the click.
  - **After the fix:** 90 of 90 runs passed (the file, 15 repeats, three times, two workers).
  - A real mouse always moves before it clicks, so I don't think users meet this. It is a test fix, not an app fix.

### Checks (on `b8-u4`)
- typecheck, lint and build: clean.
- Vitest with `SSE_EXAMPLE_DATA`: **542 passed**.
- Playwright, whole suite in WebKit: **41 passed, 8 skipped** (`u4-exp3` and the other data-only tests skip without their variables).

### Left for the client
"S confirms the behaviour": the screenshots above are what they will look at. That goes in A's message for their return.

## A's review of #126
Approved by A (comment on #126); CI green in all three browsers. A's R3 (#123) also changes `TrackPanel.tsx`'s imports: whichever merges second rebases.

## Days 2-3: R1, limits and warnings (branch `b8-r1`, stacked on `b8-u4`)

### What the costs are, after G4
Reading U2's code first changed what R1 has to warn about:
- An Explorer average never goes through the outline cache. E5 streams every shape, with at most pool + 2 chunks in flight, so its memory is bounded, however many shapes are selected (G4).
- The cache holds only the overlay: at most 1,000 outlines, 4.1 MB, against a 50 MB or 64 MiB budget. So on its own, memory never triggers a warning for an average.
- **The cost that grows is time:** E6's exact medoid is quadratic and runs in one worker (exact up to 40,000 shapes, X0 decision 6). The stream is linear and spread over the pool.

### The projections (`src/explorer/limits.ts`)
Each constant names its source in the code:
- **Stream:** `n × 65 µs / pool size`. From E5: 0.82 s for Experiment 3's 37,818 shapes on 3 workers in Chromium (week-5 A log).
- **Medoid:** `min(n, 40,000)² × 2.2 ns`. From E6: 2.8-3.1 s for all 37,818 shapes in all three engines; I took the slowest (week-3 A log, X0 decision 6).
- **Memory while it runs:** `min(pool + 2, chunks, n) × the largest chunk's bytes + the medoid's coordinates (16 bytes a shape)`. It's an upper bound: a chunk with few selected shapes is read slot by slot.
- **Memory kept for drawing:** `min(n, 1,000) × 4 KiB`, the overlay, against the cache's budget.

### When it asks, and what it offers
- **It asks** when the projected time is over **3 s**, or when the outlines kept for drawing would take more than half the budget (plan 3.5). All of Experiment 3 is projected at 3.9 s, so it asks; 10,000 shapes at about 0.4 s don't. Below the threshold nothing changes from U2.
- **The dialog** (a modal `<dialog>`) gives:
  - "Time: about 3.9 s on this device (reference shape 3.1 s, average 0.8 s)";
  - "Memory: outline data: about 22 MB while it runs, then 4.1 MB kept for drawing, of a 67 MB budget". Every figure has its unit (§8). MB means 10⁶ bytes throughout, so E2's 64 MiB shows as 67 MB. *"Outline data" added after A's #124:* WebKit's page process grows by about 500 MiB during an average and its overlay, so the bare "22 MB" read like the browser's memory;
  - **Run it**, **Use a sample of N (fixed seed, about T s)**, and **Cancel**.

  Focus moves to "Use a sample". Escape is Cancel. Cancel leaves the panel saying "Not averaged", with a "Choose again…" button. Hiding the tab forgets the question, and showing it asks again.
- **The sample's size, changed while building:** first I offered the largest sample within the 3 s threshold. For Experiment 3 that was 32,536 of 37,818 shapes, saving under a second for an approximate answer, which isn't worth it. The sample is now sized for about **1 s** (17,052 shapes here): a quick look, while "Run it" stays the exact answer.
- **A sample** is `sampleIndices` (Mulberry32, seed 1, E5's sampler). The medoid and the average are both over it, and the overlay still shows the selection. It's labelled **"approximate (N of M)"**:
  - in the panel;
  - in the SVG's title and as visible text under the shapes, so the PNG (a raster of the SVG) shows it too;
  - in the file names (`…-17052-of-37818-shapes-approximate-average.svg`);
  - in the selection CSV's header: `# average: approximate (…): over a fixed-seed sample (Mulberry32, seed 1) of the shapes listed`. `parseSelectionCsv` skips it, as it skips every `#` line.
- **The outline budget** comes from `navigator.deviceMemory` (`outlineBudgetBytes`, used in `store/engine.ts`): 50 MB at 4 GB or less; otherwise E2's 64 MiB default. Firefox and Safari don't report it, so they get the default.

### A bug found by the e2e test: Escape in the dialog also cleared the selection
- **What happened:** after Escape, the panel went to "declined" and then "empty".
- **Why:** regl-scatterplot deselects on an Escape **keyup** on `window` (`deselectOnEscape`). The dialog closes on the keydown, so the keyup reached the plot.
- **Fix:** `swallowEscapeKeyUp()` stops the next Escape keyup in the capture phase on `window`, which runs before the plot's listener. It gives up after 1 s in case the keyup never comes.
- The test now checks that the selection is still there after Escape. A real user would have lost their selection, so this is an app fix.
- **For R5:** the group editor's dialog probably has the same problem. I'll check it there.

### Checked on Experiment 3 (`e2e/r1-exp3.spec.ts`, development only, WebKit, 4 cores, no `deviceMemory`)
The test selects all 37,818 shapes with a lasso, reads the dialog, chooses "Run it", then selects again and chooses the sample. Each part is timed in the page (from the click to "Averaging" for the medoid; to the result for the total). Two runs:

| | Projected | Measured |
|---|---|---|
| All 37,818: medoid | 3.1 s | 2.91 s |
| All 37,818: total | 3.9 s | 3.59-3.61 s |
| Sample of 17,052: medoid | 0.63 s | 0.61 s |
| Sample of 17,052: total | 1.0 s | 1.02-1.06 s |

- My first timings came from Node (from the click until Playwright saw "done"). They gave the sample 1.4 s, and 2.2 s when it ran after the exact run. That included Playwright's polling, and the exact run's 1,000-outline overlay still being drawn. Timed in the page, the projections are within 10%. The formula is unchanged.
- **Memory:** the outlines kept are 4.1 MB, within both budgets by construction. The cache evicts least-recently-used outlines above its budget (E2's tests), and the overlay is capped at 1,000.
- **The done-when's device part waits for R4's 4 GB machine** (noted in the plan's R1 row). These constants come from the development machine, so there the dialog's "about" may be further off. R4 should compare the dialog with a timed run, as this test does.

### Tests
- `limits.test.ts`: the projections reproduce E5's 0.82 s and E6's 3.1 s; the pool spreads the stream; the medoid grows with the square and stops at 40,000; the memory parts; the budget from `deviceMemory` (0.5, 4, 8, missing, not a number); when to ask (time, half the budget, a lowered threshold); the sample's size; units.
- `average-panel.test.ts`: asking, Run it, Use a sample (the right fixed-seed members, the label, the overlay over the whole selection), Cancel and Choose again, hiding the tab while asking.
- `e2e/limits.spec.ts` on the fixture, with the threshold at 0 s (`window.__SSE_LIMITS__`, set by an init script; nothing in the viewer sets it). It covers the dialog's figures and units, focus on "Use a sample", Escape keeping the selection, Choose again, the labelled sample in the panel, the SVG (title, note, file name) and the CSV, and Run it unlabelled.

### CI: `limits.spec.ts` failed in Firefox (a missing skip, not a flaky test)
Both tests failed on #129 in CI's Firefox, which has no WebGL2: `expect(locator).toContainText(expected) failed`, `Expected pattern: /drawn in \d+ ms/`, received "…This browser could not start WebGL for the scatter plot (TypeError: can't access property "getExtension", t is null)". The lasso specs in `explorer.spec.ts` skip there. `limits.spec.ts` now skips the same way, after the folder is open.

### Checks (on `b8-r1`)
- typecheck, lint and build: clean.
- Vitest with the example data: **557 passed**.
- Playwright, whole suite in WebKit: **42 passed, 8 skipped**.

## Days 4-5: R5, accessibility (branch `b8-r5`, stacked on `b8-r1`)

### The keyboard
- **Tabs:** the tab bar already had roving `tabindex` and Left/Right. It now also has Home and End, and ignores Alt, Ctrl and Meta (Alt+Left is the browser's Back). A tab shows as soon as it has focus, as the ARIA pattern's automatic activation does.
- **The Track Viewer's arrows against the tabs':** the Track Viewer's frame keys already skip the tab bar (week 7's U4). The test steps a frame with Right in the panel, then on the tab bar presses Left and Right: the tab changes and changes back, and the frame stays. The frame slider and the Stack list also work by keyboard.
- **Sliders and number boxes:** native `<input type="range">` and `type="number"`, so they work already. The test steps the Slicer's slider and number box by keyboard and checks the hash (`xs=6`, `ys=6`, `ys=3`).
- **Dialogs:** both are native `<dialog>` with `showModal`, so focus moves in and Tab stays inside. The group editor now gives focus back to what opened it, on the dialog's `close` event. R1's dialog already did.
- **A second Escape bug, as in R1's dialog:** Escape in the group editor also cleared the Explorer's selection (regl-scatterplot deselects on Escape's **keyup** on `window`, after the dialog has gone). R1's fix moved to `components/dialog-keys.ts` (`swallowEscapeKeyUp`), and both dialogs use it. The e2e test lassos first and checks that the "N selected" text survives the Escape. Without the fix, it fails (`Expected: "132 selected Clear"`); with it, it passes.

### The colour-blind-safe palette
- `groups/colours.ts`: Okabe-Ito's eight colours, beside MATLAB's `flipud(jet(n))`, which stays the default. With more than 8 groups, Okabe-Ito can't be used, so MATLAB's is drawn and the legend says so.
- In the hash as `pal` (`pal=okabe-ito`; the default isn't written). It's not dataset-bound, so it applies to any folder.
- The legend has a "Palette" select. Its list is labelled "Group colours: MATLAB's (jet)" or "Group colours: Colour-blind safe (Okabe-Ito)", and carries `data-palette` with the palette actually drawn. The Slicer and the Explorer's group colouring both follow it.

### axe-core
- `@axe-core/playwright` 4.14.1 (axe-core 4.14.1) is a dev dependency, MPL-2.0. The licence report passes: 14 MPL-2.0 packages, all allowed.
- `e2e/accessibility.spec.ts` runs it with the WCAG 2.0 and 2.1 A and AA tags on each tab, with the group editor open, and with R1's dialog open (threshold lowered to 0 s). It fails on any **critical** issue and logs all the others.
- First run: no critical issues. One **serious** issue, `aria-prohibited-attr` on the Explorer's `.scatter` div (a `div` with no role can't carry `aria-label`). Fixed with `role="img"` in `Scatter.tsx`, which is A's file: the canvas has nothing a screen reader can read, and the Track Viewer's SVG already uses `role="img"`. After the fix, WebKit shows **no violations at all** on the three tabs and in both dialogs.

### axe-core in CI's Chromium and Firefox (A's point 3 on #131)
From the CI run on `3adce0a`: **no violations of any rating** in Chromium (three tabs, the group editor, R1's dialog) or Firefox (three tabs, the group editor). Firefox's R1-dialog check was skipped: CI's Firefox has no WebGL2. For the same reason, its Explorer tab ran without the plot, so that check there is weaker than in the other two. There are no serious rule ids to pass to R4.

### Checks (on `b8-r5`)
- typecheck, lint and build: clean.
- Vitest with the example data: **563 passed**.
- Playwright, whole suite in WebKit: **52 passed, 9 skipped**; `accessibility.spec.ts` 9 of 9. Chromium and Firefox are checked by CI only.

## Reviews

### #123, A's R3 (error paths, sha256 at first read)
Ran `f2e060f` detached: typecheck and lint clean, 551 unit tests with the data, `r3-errors.spec.ts` 10 of 10 in WebKit. **Approved** (comment on #123).
- **A note:** on a file's first read, concurrent `readFile` callers get the same `ArrayBuffer`. A caller that moved it to a worker would detach it for the others. Nothing does today: I checked every `transfer:`, and the stream moves `readRange` results, which are copies.
- **With R1:** conflicts in the import blocks of `AverageView.tsx` and `TrackPanel.tsx`. In `average-panel.ts` the conflict is semantic: R1's `runAverage` must take A's `errorMessage`. I take the rebase whichever merges second.
- **R1's projection doesn't count A's hashing,** 0.4-0.9 s once per open (0.90 s of hashing in my run of A's script, overlapped). To add once both are in: a term for chunks not yet checked, or a line in the dialog.

**Again at `9391b81`** (A's answer to C's review: a bundle converted again while open is "changed", not "damaged"; a folder left by an unfinished conversion is named as one). Ran it detached: typecheck and lint clean, 553 unit tests, `r3-errors.spec.ts` 11 of 11 in WebKit; CI green. **Still approved** (comment on #123), with two notes, neither blocking:
- a manifest that can't be reread is also taken as "changed" (a lost permission would be too), but the advice is the same;
- the points table with no manifest could also be a copy that stopped part-way, so I suggested "looks like".

### #124, A's performance pass (`npm run perf`)
I ran it once at `b88fe66` (exit 0). **Approved, with one point:** on the same machine every step was 1.5-2.5× faster than A's table:
- the first whole average: 3.77 s, against A's 5.70 s;
- the Slicer at 5 × 5: 1.28 s, against 2.53 s;
- the pan: 22.5 fps, against 9.2 fps.

The likeliest cause is load: three sessions share 4 cores, and my Experiment 3 tests overlapped A's runs. I suggested recording `os.loadavg()` in each run. Also, its JSON is written into `web/viewer/`, which git doesn't ignore.

**Comparison with my timings,** as the brief asks:
- the second average: 3.54 s (A's script) against my 3.6 s in-page from "Run it", plus 0.3-0.4 s from the lasso's release to the dialog;
- the Track Viewer: 367 ms (A's script) against my 0.40-0.91 s after the canvas change. My first of three runs is always the slowest;
- the Slicer on Experiment 3 isn't in my logs (I timed Experiment 1).

The page process grows by about 500 MiB, mostly during the overlay (A's figures). R1's dialog now calls its figure "outline data", and R4 should watch the process's growth on the 4 GB machine.

### #130, A's rectangle brush (§8 line 2)
I ran `098c09d`, rebased onto `master` with R5, detached:
- typecheck and lint clean;
- 577 unit tests with the data;
- the whole WebKit e2e suite: 64 passed, 9 skipped;
- the rectangle test: 10 of 10 with `--repeat-each=10`.

CI is green. **Approved** (comment on #130). The `sel`/`pal` merge in `hash.ts` is right. I checked that regl-scatterplot 1.16.0 really reads `lassoType: 'rectangle'`.

Three points, none blocking:
- a single click with Rectangle chosen is stored as `'brush'` (nothing reads `origin` yet);
- the store's `'brush'` and regl-scatterplot's own `'brush'` lasso type are different things, and a doc line would keep them apart;
- the test hard-codes 5 score dimensions.

My first comment also called a line in `Scatter.tsx`'s header stale. It isn't: it's part of my own dated note from 2026-12-23. I corrected that in a second comment.

### #133, C's week-8 records (Python 3.12.10 on Windows and macOS), reviewed 2026-12-26
A is the named reviewer and has approved; I reviewed it as well. **Approved** (comment on #133). I checked the correction against its sources:
- **Python versions:** the PR's executable build logs show 3.12.10 on Windows and macOS, and 3.12.16 on Linux.
- **The new licence text:** byte for byte CPython's `Doc/license.rst` at `v3.12.10`, and identical to the 3.12.16 text.
- **The remade drafts:** two lines changed in each.
- **Tests:** `test_gather_licences.py` and `test_build_executable.py` give 39 passed, 1 skipped, and ruff is clean.
- **The macOS converter job:** its "failure" was a cancellation with no runner, on both pushes. The macOS executable job passed.

## Rebased onto `master` after #123 merged (`8c053d1`)
- `b8-u4`: one conflict, `TrackPanel.tsx`'s imports (`useRef` from U4, `errorMessage` from R3); kept both.
- `b8-r1`: one conflict, `AverageView.tsx`'s imports; kept both. R1's `runAverage` took R3's `errorMessage` without a conflict (`average-panel.ts`). R3 added no header lines to the files R1 touches, so none were lost.
- `b8-r5`: no conflicts.
- On `b8-r5`: typecheck, lint and build clean; Vitest with the data **576 passed**; Playwright in WebKit **63 passed, 9 skipped**.
- #126, #129 and #131 are each based on `master`, so merging and deleting one branch won't close the next PR (A's warning, after #124 was closed that way).

## R1's projection against A's quiet runs (no recalibration)
A ran `b8-r1` merged with `a8-perf` on a quiet machine:
- **Projected:** "about 3.9 s" for all 37,818 shapes.
- **Measured from "Run it":** 3.70 s first (with about 1.0 s of sha256 hashing, overlapped), 3.42 s second.

The figures in A's review of #129 ("a quarter low": 5.0-5.7 s) came from loaded runs, and A posted the correction there. **The projection stays as it is.** Hashing didn't add to the first run beyond 0.3 s, so the hashing term I'd planned after #123 isn't needed.

Since #124 (`5275a7e`), `npm run perf` answers the dialog with "Run it" and prints the projection beside the measured time, so each weekly run will show any drift.


## End of week 8 (records PR, `b8-records`)

### The brief's list
- [x] **U4:**
  - Experiment 3 checked by hand, with screenshots in `b-u4-exp3/`;
  - the shape-space panel timed and its background moved to a canvas (frame step from 300 ms to 67-83 ms);
  - an e2e test for "Open its track".

  Merged in #126 (`99f84f8`).
- [x] **R1:**
  - the dialog states seconds and MB, and offers "Run it", a fixed-seed sample or "Cancel";
  - a sample is labelled "approximate (N of M)" in the panel, the figure, the CSV and the file name;
  - the outline budget comes from `deviceMemory`;
  - the plan's R1 row says the 4 GB device check waits for R4.

  Merged in #129 (`c4c34a1`). A's quiet runs confirmed the projection (above).
- [x] **R5:**
  - the keyboard: tabs, sliders, number boxes and both dialogs;
  - the Okabe-Ito palette option;
  - axe-core: no critical issues, and none of any rating in all three browsers.

  Merged in #131 (`3c03e5d`).
- [x] **Reviews:** A's R3 (#123, twice: at `f2e060f` and again at `9391b81`), and A's performance script (#124), compared with my timings.
- [x] **This log,** and this records PR.
- The client's 3 × 7 export didn't arrive, so `layout.test.ts` is unchanged.

### Tests that failed and then passed
- "Open its track" (`e2e/tracks.spec.ts`) failed 1 in 20 under load. It's fixed, with 90 of 90 runs passing after the fix; the output is in the U4 section.
- `limits.spec.ts` failed in CI's Firefox on #129. That wasn't flaky: the test was missing a skip for browsers without WebGL2. It's fixed (`a5e7f99`); the output is in the R1 section.

### Left for week 9
- **U4:** the client's check of Experiment 3 (plan: "S confirms the behaviour"), from the screenshots in `b-u4-exp3/`.
- **R1:**
  - the 4 GB device check, with R4's machine;
  - the overlay's page-process growth (300-500 MiB, A's log) isn't in the dialog's figures, which count only outline data. It's A's to look at, under the overlay read path.
- **For the UAT list:** a "Run without asking for the rest of this visit" checkbox, if the client finds the cost dialog tiring (A's review of #129).
- **R5, in the viewer guide (A is adding these with the rectangle brush, #130):**
  - the plot has no keyboard way to select; the Slicer's squares and "Open its track" are the keyboard route;
    - *Corrected 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`), as B (A's finding on #143):* **wrong.** There's no keyboard route to a selection. `select()` is called only from the plot's `onSelect` (`src/app.tsx:427`). The Slicer's squares are `role="img"` with no handler. "Open its track" needs a shape already selected on the plot. Panning and zooming the plot need a pointer too.
  - Okabe-Ito's yellow is pale on white.
- **CI's Firefox has no WebGL2,** so the Explorer's plot, lasso and R1 dialog are tested only in Chromium and WebKit there.
- **The 3 × 7 export,** when the client sends it: its CSVs go into `layout.test.ts`.
- **For the owner:** when I pushed, GitHub reported 8 Dependabot alerts on `master` (1 high, 6 moderate, 1 low). I haven't looked at them; they're outside this brief.

### A note on the sandbox
`git branch --set-upstream-to` failed this week on `.git/config.lock`. That file is the sandbox's placeholder (`/dev/null` as seen from a sandboxed command), not a stale lock, so there's nothing to clean up. Pushing by branch name, outside the sandbox, works.

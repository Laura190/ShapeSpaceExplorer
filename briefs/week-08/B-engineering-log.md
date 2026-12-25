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

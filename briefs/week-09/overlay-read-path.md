# The overlay's read path (week 9, day 4)

*Written 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`) as A, the technical lead. Brief: `briefs/week-09/A-tech-lead.md`, day 4. The question came from week 8 (`briefs/week-08/A-engineering-log.md`, finding 1).*

## The questions

1. Week 8 found that the overlay after a whole-selection average takes 0.7-1.6 s more than the average, and that the page process grows by about 300 MiB while it runs. Would reading the overlay's outlines through the outline cache make it faster or smaller?
2. Is the memory held by WebKit's `Blob.slice` reads?

## Short answers

1. **The overlay already reads through the cache.** Week 8's note that it used `readOutline` was wrong: `overlayOutlines` in `src/explorer/selection-average.ts` calls `cache.get`. Reading is not where the time goes. On Experiment 3, drawing the outlines takes about 415 ms every time. Reading takes 260-310 ms the first time and 2-4 ms after that. I tried two read changes. Neither is kept: one saved about 90 ms on the first read only, and the other saved nothing clear.
2. **No.** The page grows by 210-230 MiB during the overlay even the second time, when it reads nothing from the files: every outline comes from the cache. The memory goes to the figure, which is about 8 MiB of SVG text holding 1,000 paths of 512 points each, and to WebKit's parse and paint of it. **For R4:** this isn't something to check in real Safari. It is our own drawing.

## How it was measured

`npm run perf` on the Experiment 3 bundle (37,818 shapes) in Playwright's WebKit, on the development machine (see `briefs/week-08/exp3-performance.md`, "Machine"). The bundle is opened through the folder input, so every read is a `File.slice()` and `arrayBuffer()`. New performance measures, kept in the code:
- `sse:overlay-read`: around `cache.get`;
- `sse:overlay-align`: the 1,000 alignments;
- `sse:overlay-svg`: `figureSvg`, which makes the figure's SVG text.

`perf.mjs` reads these and the cache's counters. It also computes the time from the alignment ending to the "Showing" note, which covers the SVG text, Preact's render and WebKit's parse and paint.

**Load.** Each run started only when the 1-minute load average was under 0.8. Before the runs it was 0.12-0.75. During the runs it peaked at 1.3-2.0, mostly from the run itself (the browser and the build server). Other sessions agreed to run nothing in that time. These numbers compare variants with each other, not against week 8's table.

## Results

The whole-selection average and overlay, "Run it" on all 37,818 shapes. The overlay's sample is 1,000 shapes (fixed seed) over 37 chunks, about 27 per chunk.

| Build | Runs | Average drawn (s) | Overlay shown (s) | Read (ms) | Alignment (ms) | SVG text (ms) | Alignment end to note (ms) | Reads | Peak RSS (MiB) |
|---|---|---|---|---|---|---|---|---|---|
| As built (first) | 5 | 3.62-3.67 | 4.38-4.47 | 261-313 | 79-89 | 217 | 418 | 789 slots + 6 chunks, 27 MiB | 945-964 |
| As built (second) | 5 | 3.35-3.40 | 3.81-3.87 | 2-4 | 66-80 | 205 | 408-413 | (cached) | |
| Whole chunks always (`wholeChunkPer1024: 0`, first) | 2 | 3.63-3.67 | 4.28-4.36 | 171-197 | 75-84 | 214-221 | 416-422 | 37 chunks, 148 MiB | 939, 1,100 |
| 8 reads at a time (`concurrency: 8`, first) | 2 | 3.62-3.64 | 4.35-4.36 | 230-250 | 73-83 | 217 | 416-420 | 789 slots + 6 chunks | 937-973 |

In the "as built" rows, all five runs give the totals, read and alignment. The draw column comes from the last two runs and the SVG text from the last one, because those measures were added in that order. Peak RSS covers all five runs. Read sizes and counts come from `window.sseViewer.outlineCache()`.

The memory during the overlay, from the page's samples (the three as-built runs; RSS at the phase's start → its peak):

| Run | First overlay (MiB) | Second overlay, nothing read (MiB) |
|---|---|---|
| 1 | 733 → 945 | 683 → 908 |
| 2 | 752 → 964 | 743 → 964 |
| 3 | 690 → 951 | 732 → 927 |

## The paint after the note (added after B's finding)

The "Showing" note is detected in a `requestAnimationFrame` callback. That is before WebKit paints the frame, so the times above stop short of the screen. B found the same for the Track Viewer (B's week-9 log, day 5). `perf.mjs` now also waits two more frames after the note (`overlayPaintedMs`). Two runs, as built, load 0.09 and 0.67 before:

| Pass | Note shown (s) | Painted (s) | Paint after the note (ms) |
|---|---|---|---|
| First | 4.41-4.42 | 5.02-5.09 | 611-672 |
| Second (run 2; run 1's second pass ran under load: average 4.10 s, alignment 144 ms) | 3.88 | 4.46 | 586 |

So a person waits about 1.4 s after the average for the overlay the first time, and about 1.06 s after that. **WebKit's paint of the 1,000 paths, about 600 ms, is the largest single part.** Then come the SVG text (about 210 ms), the parse, the read (first time only) and the alignment. The week-10 proposal's target is therefore measured to the painted frame.

## What was tried, and why neither is kept

- **Whole-chunk reads every time.** The first read is about 90 ms faster: 37 reads of 4 MiB each instead of 789 small ones. But it reads 148 MiB instead of 27 MiB, one of the two runs peaked at 1,100 MiB, and the setting applies to every user of the cache (the Track Viewer and the Slicer too). Saving 90 ms on the first overlay, which is 2% of it, doesn't pay for that.
- **8 reads at a time instead of 4.** 230-250 ms against 261-313 ms. That is within the spread, so the gain is unclear.

The brief's rule was to keep a change only if it is faster or smaller with the same shapes. Neither change makes the overlay clearly faster or smaller.

## Where the time does go, and a proposal for week 10

After alignment, the overlay takes about 415 ms to reach the page, and about 600 ms more to be painted. `figureSvg` takes about 210 ms of that: one `toPrecision(6)` call per coordinate gives 1 million numbers as text, about 8 MiB. Preact then sets it as `innerHTML`, and WebKit parses and paints 1,000 paths in the remaining 200 ms. The same text is rebuilt on every render of the panel, for example when a checkbox is ticked.

**Proposal (owner A, week 10, with B for the figure; not started):**
- Draw the on-screen overlay on a canvas.
- Keep `figureSvg` for the SVG and PNG exports.
- Or keep SVG and draw fewer points per faint overlay line (at 360 px, 512 points per outline is far more than the screen shows).
- Either way, build the text once per overlay, not on every render.

The aim would be the overlay painted within about 100 ms of the alignment ending (measured to the painted frame, `overlayPaintedMs`) and the 200 MiB gone. It needs its own before-and-after timing, by this same method.

# Draft comment for issue #16 (X0), decision 2

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as A. **Date:** 2026-12-23.
- **Status:** approved by the project owner and **posted on #16** on 2026-12-23 (https://github.com/Laura190/ShapeSpaceExplorer/issues/16#issuecomment-8004507077), with its last line updated: the client has agreed to the M2 sign-off meeting, and the date is still to set. #16 is closed.

---

**Decision 2 (laptops without a separate graphics card): the client's laptop check, 2026-12-23**

The laptop: a Lenovo ThinkPad (machine type 20JX), Intel Core i7 6th generation with built-in **Intel HD Graphics 520**, 16 GB, Ubuntu Linux, its own 1920 × 1080 screen at scale 1. The data: Experiment 3, 37,818 points, panned for 10 s by `check-scatter.html`.

| Browser | Power | Median fps | Slowest 5% | Frames in 10 s | Time to draw | By hand |
|---|---|---|---|---|---|---|
| Chrome 157 | plugged in | 29.9 | 20 | 261 | 270 ms | smooth |
| Chrome 157 | battery | 30.0 | 20 | 267 | 495 ms | smooth |
| Firefox 152 | plugged in | **60.8** | 57.9 | 599 | 191 ms | smooth |

Graphics acceleration was used in every run. Battery made no difference to the frame rate.

**Reading:**
- The chip itself copes: Firefox holds the screen's 60 fps.
- Chrome runs at exactly half of that. Each frame takes just over 1/60 s, so a new picture appears every other refresh. That is on the 30 fps line the decision set, not clearly above it, though the client found dragging smooth.
- Chrome on Linux draws through ANGLE over OpenGL; on Windows and macOS it takes other routes, so this is likely its worst case.

**Follow-up, as decision 2 says** (drawing settings, not the library): the check page compared six drawing settings in one run each (point size, square points, blending), in Chrome at full size and in a half-size window, and in Firefox.

| Drawing | Chrome, full size | Chrome, half size | Firefox, full size |
|---|---|---|---|
| **viewer's: 3 px round, blended** | **30** (slowest 5%: 29.9) | 30 (29.9) | **61** (57.9) |
| 2 px round, blended | 30 (29.9) | 30 (29.9) | 61.1 (57.8) |
| 3 px square, blended | 20 (20) | 30 (29.9) | 58.8 (58.1) |
| 3 px round, no blending | 30 (29.9) | 30 (29.9) | 61.1 (57.9) |
| 3 px square, no blending | 29.9 (20) | 30 (29.9) | 58.7 (58.3) |
| 2 px square, no blending | 20 (20) | 30 (20) | 58.8 (58.1) |

Median frames a second, with the slowest 5% in brackets.

- No setting takes Chrome above 30, and a canvas with about a third of the pixels doesn't either. So Chrome's 30 here doesn't come from our drawing: it holds that rate whatever the work, while Firefox draws the same plot at 60 on the same chip. Square points cost more on Chrome's route (20 fps).
- With the viewer's settings, Chrome now ran at a steady 30 (301 frames in 10 s, slowest 5% at 29.9), and dragging felt smooth in both browsers.
- The client finds 2 px points a bit small.

**Decision 2: settled, no change.** On this integrated-graphics laptop the viewer's drawing meets the 30 frames-a-second bar in Chrome and reaches the screen's 60 in Firefox. The viewer keeps its settings (3 px round, blended), and the library stays **regl-scatterplot** (decision 1). Nothing changes for the engine (E4 and E5 are merged).

With decision 2 settled, **X0 is complete and M1 is closed.** The M2 sign-off date in week 5 is still to agree with the client.

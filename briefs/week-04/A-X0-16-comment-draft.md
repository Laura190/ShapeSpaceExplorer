# Draft comment for issue #16 (X0), decision 2

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as A. **Date:** 2026-12-23.
- **Status:** draft for the project owner to approve. Not posted. #16 stays open until the Chrome follow-up (`S-drawing-settings-check.md`) is back.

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

**Next, as decision 2 says** (drawing settings, not the library): the check page now compares six drawing settings in one run (smaller points, square points, no blending, and combinations), and the client runs it once in Chrome. If one reaches 60 fps and looks the same, the viewer uses it, and decision 2 is settled. Nothing changes for the engine (E4 and E5 are merged).

The library stays **regl-scatterplot** (decision 1).

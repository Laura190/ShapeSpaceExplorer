# Experiment 3 performance, week 8

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-25.
- **What:** the first run of plan §7.1's "scale and performance" layer, scripted as `npm run perf -- --bundle <folder>` (`web/viewer/scripts/perf.mjs`), and §8's memory line ("Outline memory never exceeds the configured budget (heap profile on Experiment 3)").
- **Code:** branch `a8-perf`, on top of R3 (`a8-r3-errors`, #123), so every file is sha256-checked at its first read.

## Machine
| | |
|---|---|
| CPU | Intel Core i5-3550, 3.3 GHz, 4 cores (2012) |
| RAM | 7.7 GB (about 3 GB free while running) |
| OS | Linux 5.15 |
| Browser | Playwright's WebKit 27.2 (the WPE build), headless. It reports its renderer as "Apple GPU", which it isn't: headless WPE on this machine draws without the GPU, so frame rates here are a floor, not what Safari on a Mac gives |
| Bundle | `bundles/exp3`: 37,818 shapes in 112 stacks, 37 outline chunks (148 MiB), tracks 54 MiB |

## Results: three runs, median, with the range
Times are taken **in the page**, from the action (the folder input's `change` event, the lasso's pointer release, the tab's click, the menu change) until the result is on screen. Playwright's own time to hand the 1,000-odd files of the folder to the browser (22-25 s) is not counted; a person choosing the folder doesn't wait for it.

| Step | Median | Range | Notes |
|---|---:|---:|---|
| Open the bundle until the points are drawn | **1.19 s** | 1.15-1.23 s | The app's own figures: read 85-156 ms, drawn 873-947 ms |
| Frame rate, idle | **60 fps** | 60.1-60.2 | |
| Frame rate, panning for 3 s | **9.2 fps** | 9.1-10.8 | 95th-percentile frame 139-144 ms. The status strip agreed (9-11 fps). Headless, without a GPU (see Machine) |
| Average of all 37,818 shapes, first time (lasso to the average drawn) | **5.70 s** | 5.49-5.71 s | Includes R3's sha256 check of all 37 chunks: 147.7 MiB, 1.57-1.89 s of hashing, overlapped with the reads |
| …the overlay drawn after it | 7.09 s | 6.94-7.27 s | 1,000 sampled outlines, aligned to the reference |
| Average of all shapes, second time | **5.03 s** | 4.73-5.07 s | No hashing (every chunk already passed) |
| …the overlay drawn after it | 5.73 s | 5.42-5.78 s | |
| Choose a feature (Area), first time | **188 ms** | 143-201 ms | Until the legend shows and the plot says it is coloured by the feature |
| Choose a second feature (Solidity), first time | 227 ms | 225-244 ms | |
| Choose the first again | **136 ms** | 101-160 ms | The column is kept; the time is the recolour |
| Space Slicer, first showing: strips at 5 × 5 (its default) | **2.53 s** | 2.46-2.55 s | The toolbar's own figure: averaged in 1.93-2.10 s |
| Space Slicer, 3 × 3 then back to 5 × 5 | 2.23 s | 2.04-2.30 s | Averaged in 1.62-2.00 s |
| Track Viewer, first showing (the first track's contour drawn) | **575 ms** | 488-593 ms | B measured 1.25-1.52 s on #112. See "Slow steps" |

The sha256 check (R3) costs the first whole-selection average **about 0.7 s** here (5.70 s against 5.03 s, medians), once per open.

## Memory: §8's line
**WebKit can't report its heap to the page,** so the script reads the resident memory (RSS) of WebKit's page process (`WPEWebProcess`) from `/proc` every 100 ms. That process holds the page, its workers and the buffers they hold off the JS heap. So this is a superset of the heap, as E5's Chromium profile was. No Chromium install was needed.

| | Run 1 | Run 2 | Run 3 |
|---|---:|---:|---:|
| Page process before opening | 264 MiB | 265 MiB | 264 MiB |
| After opening, drawn | 451 MiB | 440 MiB | 439 MiB |
| Peak, during the two averages and overlays | 915 MiB | 973 MiB | 968 MiB |
| **Outline cache, peak** | **3.9 MiB** | **3.9 MiB** | **3.9 MiB** |
| Outline cache budget | 64 MiB | 64 MiB | 64 MiB |

- **The outline cache stays within its budget: 3.9 MiB of 64 MiB at its peak** (the overlay's 1,000 outlines × 4 KiB). Each kept outline is a copy, not a view on a whole chunk (`outline-cache.ts`, `outlineAt`), so its counted bytes are its real bytes. **§8's memory line passes for the cache.** Averages don't use the cache; they stream chunks (plan G4).
- **The process grows by about 500 MiB during the averages and overlays,** and comes back down only part of the way (to 830-870 MiB). Most of the rise comes **during the overlay**, not the average: in run 2, 515-587 MiB during the first average, then 958 MiB during its overlay, 775 MiB during the second average, then 877 MiB during its overlay. It does **not** grow from the first run to the second, so it isn't a leak: it looks like memory WebKit frees late.
  - **For R1 (B):** a 4 GB machine has perhaps 1-1.5 GB for the browser. A page process at about 1 GB after one whole-selection average is worth R1's dialog knowing about. The 50 MB cache budget at 4 GB (plan) is the small part.
  - The overlay's rise is in my log as a "slow step" to look into (it also takes 0.7-1.6 s).

## No request carries bundle data (§8)
The script records every request the page makes after the app has loaded, except the app's own built scripts (the engine's worker). A fourth run, the same in every other way, recorded **none** across the whole run: the open, the averages, the features, the Slicer and the Track Viewer. That run fails (exit 1) if any request is made.

## Rerunning it weekly
```bash
cd web/viewer
npm run perf -- --bundle "$SSE_EXAMPLE_DATA/bundles/exp3"
```
- It builds the app (`--no-build` serves the existing `dist/`), serves it with `vite preview`, prints the table above for one run and writes the full JSON beside it, with every memory sample. `--browser chromium` or `firefox` work where Playwright has them installed; on Linux the memory comes from `/proc` for each.
- It takes about 1.5 minutes, most of it Playwright handing the folder to the browser.
- Exit 0 when every step ran; 1 when a step failed (its row says why) or the page threw.
- It isn't in CI: it needs the data (§7.1).

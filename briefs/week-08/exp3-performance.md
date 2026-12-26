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

## Results: three runs on a quiet machine, median, with the range
*Rerun 2026-12-25 by Claude (Opus 5.5, `claude-opus-5-5`) as A, after B's review of #124.* B ran the script on the same machine and got figures 1.5-2.5× faster than my first table. The cause was **load**: three sessions share these 4 cores, and Playwright runs overlapped mine. The script now records the 1-minute load average before, during and after each run, and warns when the machine was busy before it started. These three runs had a load of 0.7-0.8 before them, except the first. Its 3.1 was most likely the tail of my own build just before it, since its times match the other two. The first table is kept below, marked as taken under load.

Times are taken **in the page**, from the action (the folder input's `change` event, the lasso's pointer release, the tab's click, the menu change) until the result is on screen. Playwright's own time to hand the 1,000-odd files of the folder to the browser (about 22 s) is not counted; a person choosing the folder doesn't wait for it.

| Step | Median | Range | Notes |
|---|---:|---:|---|
| Open the bundle until the points are drawn | **0.66 s** | 0.64-0.66 s | The app's own figures: read 45-61 ms, drawn 498-516 ms |
| Frame rate, idle | **60 fps** | 60.4-60.5 | |
| Frame rate, panning for 3 s | **23.3 fps** | 23.3-23.4 | 95th-percentile frame 48-50 ms. The status strip agreed (24 fps). Headless, without a GPU (see Machine) |
| Average of all 37,818 shapes, first time (lasso to the average drawn) | **3.96 s** | 3.94-3.99 s | Includes R3's sha256 check of all 37 chunks: 147.7 MiB, 0.98-1.03 s of hashing, overlapped with the reads |
| …the overlay drawn after it | 4.85 s | 4.83-4.88 s | 1,000 sampled outlines, aligned to the reference |
| Average of all shapes, second time | **3.51 s** | 3.50-3.52 s | No hashing (every chunk already passed) |
| …the overlay drawn after it | 3.99 s | 3.98-3.99 s | |
| Choose a feature (Area), first time | **77 ms** | 74-78 ms | Until the legend shows and the plot says it is coloured by the feature |
| Choose a second feature (Solidity), first time | 158 ms | 156-161 ms | |
| Choose the first again | **89 ms** | 87-94 ms | The column is kept; the time is the recolour |
| Space Slicer, first showing: strips at 5 × 5 (its default) | **1.49 s** | 1.47-1.50 s | The toolbar's own figure: averaged in 1.16-1.20 s |
| Space Slicer, 3 × 3 then back to 5 × 5 | 1.23 s | 1.23-1.28 s | Averaged in 1.04-1.07 s |
| Track Viewer, first showing (the first track's contour drawn) | **382 ms** | 363-395 ms | |

The sha256 check (R3) costs the first whole-selection average **about 0.45 s** here (3.96 s against 3.51 s, medians), once per open.

**R1's projection (#129) against these:** I ran the script once on B's R1 branch merged with this one. The cost dialog projected **about 3.9 s** for all 37,818 shapes, and "Run it" to the average drawn took 3.70 s (first run, with hashing) and 3.42 s (second). So the projection is close here, slightly high, and my review of #129 was wrong to call it a quarter low: that came from the loaded table below. The script answers the dialog with "Run it" and prints the projection beside the measured time.

### First table, taken under load (2026-12-25, morning)
Kept for comparison. Every step is slower by a similar factor (1.4-2.5×), so the cause is the machine, not the code.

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

## Week 9: the Pages deployment (§8 line 1)
*Added 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`) as A (week 9), with `npm run perf -- --url`.*

The same script, driving `https://laura190.github.io/ShapeSpaceExplorer/viewer/` (Pages run 51924415414, `master` at `6f51c64`; the same asset names as a local build of that commit) instead of a local `vite preview`. Three runs against Pages and three against the local build, alternating, same machine and browser (WebKit 27.2, headless), each started with the 1-minute load **below 0.8** (0.71-0.78) and 60 s after the run before. Other sessions were testing on the machine during the runs (load peaked at 1.9-3.7 during them), and about 1 GB of memory was free with 1.7 GB of swap in use, so the ranges are wider than week 8's. Compare the medians.

| Step | Pages: median | Pages: range | Local: median | Local: range |
|---|---:|---:|---:|---:|
| The app loads (Playwright's clock, to the `load` event; not a step below) | 0.42 s | 0.36-0.43 s | 0.11 s | 0.11-0.12 s |
| Open the bundle until the points are drawn | **0.43 s** | 0.42-0.43 s | **0.52 s** | 0.42-0.53 s |
| Frame rate, panning for 3 s | 23.5 fps | 14.1-23.8 | 23.7 fps | 22.6-24.9 |
| Average of all 37,818 shapes, first time (with the sha256 check) | **3.73 s** | 3.66-4.32 s | **3.71 s** | 3.67-4.14 s |
| …the overlay drawn after it | 4.48 s | 4.42-5.47 s | 4.48 s | 4.41-5.16 s |
| Average of all shapes, second time | **3.44 s** | 3.38-3.94 s | **3.40 s** | 3.39-3.90 s |
| …the overlay drawn after it | 3.93 s | 3.86-4.66 s | 3.89 s | 3.88-4.41 s |
| Choose a feature (Area), first time | 80 ms | 71-111 ms | 89 ms | 75-94 ms |
| Space Slicer, first showing: strips at 5 × 5 | 1.31 s | 1.28-1.86 s | 1.35 s | 1.27-1.95 s |
| Track Viewer, first showing | 330 ms | 309-603 ms | 328 ms | 319-366 ms |
| Page process memory: opened / peak | 451-460 / 938-995 MiB | | 449-456 / 976-1,022 MiB | |
| Outline cache, peak | 3.9 of 64 MiB | | 3.9 of 64 MiB | |

- **No difference beyond the noise,** as expected: once the app's files are loaded, everything runs on the machine, and the bundle is read from the local disk either way. The only step that differs is loading the app itself (about 0.3 s more over the network, before any folder is chosen). The slowest of each set (Pages run 3, local run 2) had the highest load during it (3.7 and 2.7): other work started mid-run.
- **Requests:** while the app loaded, 11, all its own files on `laura190.github.io` (the page, nine scripts and one stylesheet, listed in the output). **After it loaded: none,** in any of the six runs, through the open, both averages, the features, the Slicer and the Track Viewer. §8 line 7 holds on the deployment as well. The only requests the script lets through after load are the app's own scripts **from the app's own origin** (the engine's worker). *B's review of #140* found that the check before the fix didn't look at the origin, so a script on another host would have passed unrecorded. The six runs predate the fix, but the deployed scripts name only three other hosts, none of them loaded as a script: `www.w3.org` (SVG namespaces), `www.npmjs.com` and `get.webgl.org` (a help link). I fetched every script the page loads and searched them for addresses.
- So **§8 line 1 is shown on the Pages deployment itself:** Experiment 3 opens from a local folder in the app served by Pages, with the whole point table, in 0.43 s.

```bash
cd web/viewer
npm run perf -- --bundle "$SSE_EXAMPLE_DATA/bundles/exp3" --url https://laura190.github.io/ShapeSpaceExplorer/viewer/
```

## Memory: §8's line
**WebKit can't report its heap to the page,** so the script reads the resident memory (RSS) of WebKit's page process (`WPEWebProcess`) from `/proc` every 100 ms. That process holds the page, its workers and the buffers they hold off the JS heap. So this is a superset of the heap, as E5's Chromium profile was. No Chromium install was needed.

Rerun on the quiet machine, three runs: 264 MiB before opening, 461-463 MiB after opening, and a **peak of 932-1,010 MiB** during the averages and overlays. That is the same picture as the first runs below; load changes the times, not the memory.

| First runs (under load) | Run 1 | Run 2 | Run 3 |
|---|---:|---:|---:|
| Page process before opening | 264 MiB | 265 MiB | 264 MiB |
| After opening, drawn | 451 MiB | 440 MiB | 439 MiB |
| Peak, during the two averages and overlays | 915 MiB | 973 MiB | 968 MiB |
| **Outline cache, peak** | **3.9 MiB** | **3.9 MiB** | **3.9 MiB** |
| Outline cache budget | 64 MiB | 64 MiB | 64 MiB |

- **The outline cache stays within its budget: 3.9 MiB of 64 MiB at its peak** (the overlay's 1,000 outlines × 4 KiB). Each kept outline is a copy, not a view on a whole chunk (`outline-cache.ts`, `outlineAt`), so its counted bytes are its real bytes. **§8's memory line passes for the cache.** Averages don't use the cache; they stream chunks (plan G4).
- **The process grows by about 500 MiB during the averages and overlays,** and comes back down only part of the way (to 830-870 MiB). Most of the rise comes **during the overlay**, not the average: in run 2, 515-587 MiB during the first average, then 958 MiB during its overlay, 775 MiB during the second average, then 877 MiB during its overlay. It does **not** grow from the first run to the second, so it isn't a leak: it looks like memory WebKit frees late.
  - **For R1 (B):** a 4 GB machine has perhaps 1-1.5 GB for the browser. A page process at about 1 GB after one whole-selection average is worth R1's dialog knowing about. The 50 MB cache budget at 4 GB (plan) is the small part.
  - The overlay's rise is in my log as a "slow step" to look into (it also takes 0.5-0.9 s on a quiet machine).

## No request carries bundle data (§8)
The script records every request the page makes after the app has loaded, except the app's own built scripts (the engine's worker). A fourth run, the same in every other way, recorded **none** across the whole run: the open, the averages, the features, the Slicer and the Track Viewer. That run fails (exit 1) if any request is made.

## Rerunning it weekly
```bash
cd web/viewer
npm run perf -- --bundle "$SSE_EXAMPLE_DATA/bundles/exp3"
```
- It builds the app (`--no-build` serves the existing `dist/`), serves it with `vite preview`, prints the table above for one run and writes the full JSON to `test-results/` (ignored by git), with every memory sample and the load.
- **Run it when nothing else is running.** It prints the 1-minute load before, during and after, and warns if the machine was busy before it started; compare only runs taken at a similar load. `--browser chromium` or `firefox` work where Playwright has them installed; on Linux the memory comes from `/proc` for each.
- It takes about 1.5 minutes, most of it Playwright handing the folder to the browser.
- If R1's cost dialog asks before the whole-selection average, the script chooses "Run it", times from that click, and records the projected time.
- Exit 0 when every step ran; 1 when a step failed (its row says why) or the page threw.
- It isn't in CI: it needs the data (§7.1).

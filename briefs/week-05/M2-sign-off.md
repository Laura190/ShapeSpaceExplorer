# Engine sign-off (M2)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead A. **Date:** 2026-12-24.
- **For:** the client, before the sign-off meeting on day 4 of week 5.

The averaging engine is finished. This page shows how closely it matches your MATLAB results, how it copes with your largest experiment, and what is still to be checked. At the end, we ask you to sign it off or to tell us what to change first.

## 1. Every result for Experiment 1 matches MATLAB

We ran all 36 checks against your MATLAB results for Experiment 1 (7,845 shapes). **All 36 pass, and none was skipped.** The run takes about 3 seconds.

The limit you agreed for an average shape is that **no point may differ by more than 0.001% of the shape's size** (1e-5, relative to MATLAB's largest point). Where both sides compute the same numbers exactly, the limit is ten million times tighter (1e-12).

| What was checked | Largest difference | Limit | Margin |
|---|---|---|---|
| Average shapes of the five fixed selections (50 to 7,845 shapes) | 0.00000094% (9.4e-9) | 0.001% | about 1,000 times inside |
| Average shapes of both groups, siKif1C and siControl | 0.00000013% (1.3e-9) | 0.001% | about 7,700 times inside |
| Average shapes of the 5 + 5 slicer strips, as computed and as displayed | 0.0000013% (1.3e-8) | 0.001% | about 770 times inside |
| Average shapes of the 25 grid squares, as computed and as displayed | 0.0000051% (5.1e-8) | 0.001% | about 200 times inside |
| Frequency fields of 10 shapes, from the stored outlines | 0.00000038% (3.8e-9) | 0.001% | about 2,600 times inside |
| Frequency fields of 10 shapes, from MATLAB's own coordinates | 1.8e-15 | 1e-12 | the same as MATLAB's gap with itself |
| Reference shapes of the selections, strips, squares and groups | none: identical | | |
| Slicer bins, strip and square counts, group counts, and your group histogram table | none: identical | | |

**Why the averages are not identical to the last digit:** the app stores outlines at half the precision MATLAB uses ("single precision", agreed at the spike review). That accounts for differences of a few millionths of a percent at most, far inside your limit. Every *choice* the engine makes is identical to MATLAB's: which shape is the reference, which strip or square a shape falls into, and how many shapes each group holds.

**One average beside MATLAB's.** This is the average of all 7,845 shapes of Experiment 1. In panel A, MATLAB's average is the blue line and the web viewer's is the orange dots; they lie on top of each other. Panel B shows how far apart they are at each of the outline's 512 points. The largest gap is 0.00000013% of the shape's size, about 7,700 times below the agreed limit (the dashed line).

![The web viewer's average of all 7,845 Experiment 1 shapes over MATLAB's, and the difference at each point against the 0.001% limit](m2-average-vs-matlab/average-vs-matlab.svg)

The full list of 36 checks is in the appendix.

## 2. Experiment 3 in the browser: fast, and memory stays bounded

We averaged **all 37,818 shapes of Experiment 3** in Chromium, using three background workers on the four-processor development machine.

- **Time:** 0.82 seconds for all shapes. That includes reading 148 MB of outlines from disk, each part once. A selection of 1,000 shapes takes 0.25 seconds.
- **Memory:** the page itself never holds more than about 2 MB of extra data, however many shapes are selected. The browser's total memory rises by about 160 MB during the first run, while it reads the outlines. It then stays bounded: three full runs back to back peaked at 212 MB above the start, then settled between 22 and 75 MB. Memory doesn't grow with bigger selections or with repeated runs.

The chart: `briefs/week-05/e5-heap-profile/e5-heap-profile.png`.

![Memory over time while averaging Experiment 3](e5-heap-profile/e5-heap-profile.png)

## 3. What is not checked yet, and when it will be

| Not yet checked | When |
|---|---|
| **Cell tracks.** The Track Viewer will be checked on three tracks against MATLAB's centres of mass. | Weeks 8-9, with the Track Viewer |
| **Safari on a real Mac.** Until then, every change is tested automatically in WebKit, the engine Safari uses. | About week 10, in the browser and device tests, on your Mac |
| **A 4 GB-memory machine, and Experiment 3 in Firefox and Safari.** Speed and memory above were measured in Chromium only. | About week 10, same tests |
| **Very large selections.** Above a size we will set in week 9, an average can be taken from a fixed sample of the shapes, to keep the app responsive. Such an average is always labelled "approximate (N of M)". | We'll propose the size in week 9, for your agreement |

The 36 checks in section 1 run the same engine code the browser runs, outside a browser, so they can run on every change. Experiment 3 has no MATLAB averages to compare with, so it is checked for speed and memory only.

## 4. Where the MATLAB results came from

- **MATLAB R2024a** (version 24.1.0.2537033) on Windows, with the toolboxes Shape Space Explorer uses.
- Exported on 2026-12-21 by `export_golden.m` (version 1.0.0) from your `experiment1_SSEresults` analysis folder.
- The group histogram table is the one you sent on 2026-12-23 (`4_Table_Group_Histograms.csv`).

## 5. What we ask at the meeting

Please either:

- **sign the engine off**, or
- tell us what you'd want changed or checked first. Anything you name goes into week 6, before the views are built on top of the engine.

If you'd like, we can also show one average shape beside MATLAB's.

---

## Appendix: all 36 checks

Run on 2026-12-24 on the current code (`master` at `9d9c723`, with #90 on top), using the command `npm run validate -- --bundle exp1 --golden golden_exp1.json --group-csv 4_Table_Group_Histograms.csv`. Result: **36 passed, 0 failed, 0 skipped**, in 3.2 s. "Identical" means not one value differs.

| Check | Largest difference | Limit |
|---|---|---|
| `slicer.x.bins` (bounds, step, centres, each shape's strip) | identical | |
| `slicer.y.bins` | identical | |
| `slicer.squares.counts` | identical | |
| `references.slicer.x` (5 strips) | identical | |
| `references.slicer.y` (5 strips) | identical | |
| `references.squares` (25 squares) | identical | |
| `display.x.strict` | 1.2e-15 | 1e-12 |
| `display.x.up-to-sign` | 9.8e-16 | 1e-12 |
| `display.y.strict` | 9.3e-16 | 1e-12 |
| `display.y.up-to-sign` | 6.0e-16 | 1e-12 |
| `display.squares.strict` | 2.2e-15 | 1e-12 |
| `display.squares.up-to-sign` | 6.5e-16 | 1e-12 |
| `references.index_set.first_50` | 0 | 1e-12 |
| `references.index_set.stack_1` | 0 | 1e-12 |
| `references.index_set.random_500_seed_42` | 0 | 1e-12 |
| `references.index_set.siKif1C_stacks_1_45` | 2.3e-15 | 1e-12 |
| `references.index_set.all` | 8.3e-16 | 1e-12 |
| `groups.counts` | identical | |
| `references.groups` | identical | |
| `groups.square_csv` (your table, byte for byte) | identical | |
| `averages.slicer.x` (5 strips) | 3.3e-9 | 1e-5 |
| `averages.slicer.x.display` | 3.3e-9 | 1e-5 |
| `averages.slicer.y` (5 strips) | 1.0e-8 | 1e-5 |
| `averages.slicer.y.display` | 1.3e-8 | 1e-5 |
| `averages.slicer.squares` (25 squares) | 5.1e-8 | 1e-5 |
| `averages.slicer.squares.display` | 4.8e-8 | 1e-5 |
| `averages.index_set.first_50` (50 shapes) | 9.4e-9 | 1e-5 |
| `averages.index_set.stack_1` (68 shapes) | 8.8e-9 | 1e-5 |
| `averages.index_set.random_500_seed_42` (500 shapes) | 3.0e-9 | 1e-5 |
| `averages.index_set.siKif1C_stacks_1_45` (5,009 shapes) | 8.1e-10 | 1e-5 |
| `averages.index_set.all` (7,845 shapes) | 1.3e-9 | 1e-5 |
| `averages.group.siKif1C` (5,009 shapes) | 8.1e-10 | 1e-5 |
| `averages.group.siControl` (2,836 shapes) | 1.3e-9 | 1e-5 |
| `fft.from_coords` (10 shapes, MATLAB's coordinates) | 1.8e-15 | 1e-12 |
| `fft.from_outlines` (10 shapes, the stored outlines) | 3.8e-9 | 1e-5 |
| `fft.matlab_stored` (MATLAB's stored fields against its own recomputation) | 1.8e-15 | 1e-12 |

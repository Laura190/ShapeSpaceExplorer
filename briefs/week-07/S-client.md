# Week 7 brief: client

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-24.

The **Explorer** and the **Space Slicer** are both working in the viewer now. This week we'd like you to check the Explorer's averages against MATLAB, the way you checked the engine. It should take about **45 minutes**, and most of that is MATLAB loading data.

## Your tasks

### 1. The Explorer against MATLAB, on three selections (about 30 minutes)
The viewer's Explorer averages any shapes you select, as `InteractiveShapeSlicer` does. A small MATLAB script, `average_selection.m`, computes MATLAB's average for the same shapes, so the two can be compared.

We'll send you:
- `average_selection.m`;
- its instructions (`AVERAGE_SELECTION_GUIDE.md`, one page);
- three selections on Experiment 1:
  - `1-small-region.csv`: 60 shapes in the middle of the map;
  - `2-stack-46.csv`: the first siControl stack;
  - `3-large-region.csv`: the left half of the map, 3,922 shapes.

If you sent us selections of your own last week, we'll send those instead.

Please:
- run the script once for each CSV, on your Experiment 1 folder (the guide gives the exact line to type);
- send us the **JSON and PNG** files it writes, three of each;
- look at each PNG beside our picture of the same selection (the `…-viewer.svg` files). Do the shapes look the same to you?

This is the script's first run outside our machines, so if MATLAB gives an error, send us the whole message. That's useful too.

### 2. Optional: one more Space Slicer export (about 10 minutes)
Our Slicer's tables already match yours exactly at 5 × 5. One more slice count would check the general case.

If you have time: run the Space Slicer on Experiment 1 at **3 x-slices × 7 y-slices**, with the same siKif1C and siControl groups. Send us the two tables:
- `4_Table_Square_Histograms.csv`;
- `4_Table_Group_Histograms.csv`.

Please also send the combined figure (`.eps`). If you don't have time, we'll check other counts in other ways.

### 3. Try the two views (about 5 minutes, or more if you like)
At **https://laura190.github.io/ShapeSpaceExplorer/viewer/**, open your Experiment 1 folder. Then:
- **Explorer:** hold **Shift** and draw round some shapes. Their average appears, with the reference shape dashed. You can save the picture, or the list of shapes as a CSV.
- **Space Slicer:** change the numbers of slices, and watch the blue and green strips redraw.

Tell us, in a few lines, anything that surprises you or feels awkward.

### 4. One date, if you haven't already sent it
**Week 9:** you'll convert Experiment 1 on your Windows computer, using only our written guide, which takes about an hour. Which days in week 9 suit you? We'll send the converter and the guide's link a day before.

(Last week we asked whether your Mac is Apple silicon or Intel. You needn't answer any more: if it's Intel, the converter installs a different way, which the guide explains.)

## What you can expect from us
- During the week, on the live site: colouring the map by a shape feature, starting with min/max ratio, Solidity, Eccentricity and Orientation.
- We'll also finish the Space Slicer, adding picture export, and make a start on the Cell Track Viewer.
- Next week: the result of your Explorer check, and the first Track Viewer screens to try.
